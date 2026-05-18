import express from "express";
import crypto from "crypto";
import Razorpay from "razorpay";
import prisma from "../lib/prisma.js";
import logger from "../lib/logger.js";
import { sendOrderConfirmationEmail } from "../lib/emailService.js";
import { orderCreationLimiter } from "../middleware/rateLimiter.js";
import { createInvoiceRecord } from "../services/invoiceService.js";
import requireAuth from "../middleware/requireAuth.js";

const router = express.Router();

// Verify env vars before initializing Razorpay
if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
  logger.warn(
    "[Payments] Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET — payment routes will be unavailable",
  );
}

// Initialize Razorpay instance (lazy — only if keys are configured)
const razorpay =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
  logger.warn(
    "[Payments] RAZORPAY_WEBHOOK_SECRET not set — falling back to RAZORPAY_KEY_SECRET for webhook verification. Set a dedicated webhook secret in production.",
  );
}

// Legacy POST /order removed — use POST /api/orders (cart-based checkout) instead

/**
 * Resolve confirmation-email recipient for both guest and authenticated orders.
 * - Guest orders (`isGuest` or `userId == null`): use `guestEmail`/`guestName`,
 *   falling back to the snapshot fields `customerEmail`/`customerName`.
 * - Auth orders: prefer the live user record (caller should `include: { user: true }`),
 *   falling back to the order's `customerEmail`/`customerName` snapshots.
 */
function resolveOrderRecipient(order) {
  if (order?.isGuest || !order?.userId) {
    return {
      email: order?.guestEmail || order?.customerEmail || "",
      name: order?.guestName || order?.customerName || "Guest",
    };
  }
  return {
    email: order?.user?.email || order?.customerEmail || "",
    name: order?.user?.name || order?.customerName || "",
  };
}

// ─── Shared post-payment helpers ─────────────────────────────────────────────

/**
 * Decrement stock for each order item inside a transaction.
 * Returns an array of items that could NOT be fulfilled (stock too low).
 */
async function decrementStockWithTracking(tx, items) {
  const stockIssues = [];
  for (const item of items) {
    const product = await tx.product.findUnique({
      where: { id: item.productId },
      select: { stock: true, name: true },
    });
    if (product && product.stock >= item.quantity) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stock: { decrement: item.quantity } },
      });
    } else {
      stockIssues.push({
        productId: item.productId,
        name: product?.name || item.productId,
        have: product?.stock ?? 0,
        need: item.quantity,
      });
      logger.warn(
        `[Payments] Stock too low for ${item.productId}: have ${product?.stock ?? 0}, need ${item.quantity}`,
      );
    }
  }
  return stockIssues;
}

/**
 * Record a stock-issue warning in order history so admins can see it.
 */
async function recordStockWarning(tx, orderId, stockIssues) {
  if (!stockIssues.length) return;
  const details = stockIssues
    .map((i) => `${i.name} (need ${i.need}, have ${i.have})`)
    .join("; ");
  await tx.orderStatusHistory.create({
    data: {
      orderId,
      status: "paid",
      note: `⚠ Stock insufficient for ${stockIssues.length} item(s): ${details}. Admin review required.`,
    },
  });
}

/**
 * Post-payment side effects: invoice, confirmation email, cart clear.
 * Called after the atomic transaction succeeds (both /verify and /webhook).
 */
async function runPostPaymentSideEffects(order, source) {
  // Auto-generate invoice (fail silently)
  try {
    await createInvoiceRecord({ orderId: order.id, prisma });
  } catch (invoiceErr) {
    logger.error(
      `[Payments][${source}] Invoice generation failed:`,
      invoiceErr.message,
    );
  }

  // Send confirmation email — works for both auth users and guests
  const recipient = resolveOrderRecipient(order);
  if (recipient.email) {
    try {
      await sendOrderConfirmationEmail({
        to: recipient.email,
        name: recipient.name || "Customer",
        order,
      });
    } catch (emailErr) {
      logger.error(
        `[Payments][${source}] Confirmation email failed:`,
        emailErr.message,
      );
    }
  } else {
    logger.warn(
      `[Payments][${source}] No recipient email for order ${order.id} — skipping confirmation`,
    );
  }

  // Clear the user's cart (auth user only).
  // Guest carts are not cleared here — the success page resets the guest cart token client-side.
  if (order.userId) {
    try {
      const cartSession = await prisma.cartSession.findFirst({
        where: { userId: order.userId },
      });
      if (cartSession) {
        await prisma.cartItem.deleteMany({
          where: { sessionId: cartSession.id },
        });
      }
    } catch (cartErr) {
      logger.error(`[Payments][${source}] Cart clear failed:`, cartErr.message);
    }
  }

  logger.info(`[Payments][${source}] Payment processed: ${order.id}`);
}

// ─── POST /verify — Verify payment signature ────────────────────────────────
router.post("/verify", async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res
        .status(400)
        .json({ error: "Missing required verification fields" });
    }

    // Verify HMAC signature (timing-safe)
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    try {
      if (
        !crypto.timingSafeEqual(
          Buffer.from(expectedSignature),
          Buffer.from(razorpaySignature),
        )
      ) {
        logger.warn(
          `[Payments] Invalid signature for payment ${razorpayPaymentId}`,
        );
        return res.status(400).json({ error: "Invalid payment signature" });
      }
    } catch {
      logger.warn(
        `[Payments] Invalid signature for payment ${razorpayPaymentId}`,
      );
      return res.status(400).json({ error: "Invalid payment signature" });
    }

    const order = await prisma.order.findUnique({
      where: { razorpayOrderId },
      include: { items: true, user: true },
    });

    if (!order) {
      logger.warn(
        `[Payments] Order not found for Razorpay ID: ${razorpayOrderId}`,
      );
      return res.status(400).json({ error: "Order not found" });
    }

    // Idempotency: already paid — return success without re-processing
    if (["paid", "captured"].includes(order.status)) {
      return res.json({
        success: true,
        orderId: order.id,
        razorpayPaymentId: order.razorpayPaymentId,
        status: order.status,
      });
    }

    // Update status + decrement stock atomically, with floor check
    let processed = false;
    await prisma.$transaction(async (tx) => {
      // Re-read inside transaction to prevent race with webhook
      const freshOrder = await tx.order.findUnique({ where: { id: order.id } });
      if (["paid", "captured"].includes(freshOrder.status)) return;

      await tx.order.update({
        where: { id: order.id },
        data: { status: "paid", razorpayPaymentId },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: "paid",
          note: `Payment ${razorpayPaymentId}`,
        },
      });

      const stockIssues = await decrementStockWithTracking(tx, order.items);
      await recordStockWarning(tx, order.id, stockIssues);

      // Earn loyalty points (idempotent via orderId referenceId + gated on loyaltyEnabled)
      // Guests have no user account — skip wallet/loyalty silently.
      if (freshOrder.userId) {
        const { earnPointsForOrder } =
          await import("../services/loyaltyService.js");
        await earnPointsForOrder(
          tx,
          freshOrder.userId,
          freshOrder.id,
          freshOrder.subtotal,
        );
      } else {
        logger.info(
          `[Payments][verify] Guest order ${freshOrder.id} — skipping wallet/loyalty`,
        );
      }

      processed = true;
    });

    // Run side effects only if this call actually processed the payment
    if (processed) {
      await runPostPaymentSideEffects(order, "verify");
    }

    return res.json({
      success: true,
      orderId: order.id,
      razorpayPaymentId,
      status: "paid",
    });
  } catch (err) {
    logger.error("[Payments] Verification failed:", err.message);
    return res.status(500).json({ error: "Payment verification failed" });
  }
});

// ─── POST /webhook — Razorpay webhook handler ───────────────────────────────
router.post("/webhook", async (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"];

    if (!signature) {
      logger.warn("[Payments] Webhook missing x-razorpay-signature header");
      return res.status(400).json({ error: "Missing signature" });
    }

    const rawBody = req.rawBody || JSON.stringify(req.body);
    const webhookSecret =
      process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;

    if (!webhookSecret) {
      logger.error(
        "[Payments] No webhook secret available for signature verification",
      );
      return res
        .status(500)
        .json({ error: "Webhook verification not configured" });
    }

    // Verify webhook signature (timing-safe)
    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    try {
      if (
        !crypto.timingSafeEqual(
          Buffer.from(expectedSignature),
          Buffer.from(signature),
        )
      ) {
        logger.warn("[Payments] Webhook signature verification failed");
        return res.status(400).json({ error: "Invalid webhook signature" });
      }
    } catch {
      logger.warn("[Payments] Webhook signature verification failed");
      return res.status(400).json({ error: "Invalid webhook signature" });
    }

    const event =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body;

    logger.info(
      `[Payments] Webhook event: ${event.event}, Payment ID: ${event.payload?.payment?.entity?.id}`,
    );

    if (event.event === "payment.captured") {
      const paymentData = event.payload.payment.entity;
      const razorpayOrderId = paymentData.order_id;
      const razorpayPaymentId = paymentData.id;

      // Atomic read + update inside transaction to prevent race with /verify.
      // Return order data for post-transaction side effects.
      let orderForSideEffects = null;

      await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUnique({
          where: { razorpayOrderId },
          include: { items: true, user: true },
        });
        if (!order) return;

        const alreadyPaid = ["paid", "captured"].includes(order.status);

        // Skip all processing if /verify already handled this payment
        if (!alreadyPaid) {
          await tx.order.update({
            where: { id: order.id },
            data: { status: "captured", razorpayPaymentId },
          });

          await tx.orderStatusHistory.create({
            data: {
              orderId: order.id,
              status: "captured",
              note: `Webhook: payment ${razorpayPaymentId}`,
            },
          });

          const stockIssues = await decrementStockWithTracking(tx, order.items);
          await recordStockWarning(tx, order.id, stockIssues);

          // Earn loyalty points (idempotent via orderId referenceId).
          // Guests have no user account — skip wallet/loyalty silently.
          if (order.userId) {
            const { earnPointsForOrder } =
              await import("../services/loyaltyService.js");
            await earnPointsForOrder(
              tx,
              order.userId,
              order.id,
              order.subtotal,
            );
          } else {
            logger.info(
              `[Payments][webhook] Guest order ${order.id} — skipping wallet/loyalty`,
            );
          }

          // Clear user's cart inside transaction (auth user only).
          // Guest carts are not cleared here — the success page resets the guest cart token client-side.
          if (order.userId) {
            const cartSession = await tx.cartSession.findFirst({
              where: { userId: order.userId },
            });
            if (cartSession) {
              await tx.cartItem.deleteMany({
                where: { sessionId: cartSession.id },
              });
            }
          }

          // Capture for post-transaction side effects
          orderForSideEffects = order;
        }
      });

      // Run invoice + email OUTSIDE the transaction (same as /verify)
      if (orderForSideEffects) {
        await runPostPaymentSideEffects(orderForSideEffects, "webhook");
      }
    }

    if (event.event === "payment.failed") {
      const paymentData = event.payload?.payment?.entity;
      const razorpayOrderId = paymentData?.order_id;

      if (razorpayOrderId) {
        await prisma.$transaction(async (tx) => {
          const order = await tx.order.findUnique({
            where: { razorpayOrderId },
          });
          if (!order || order.status !== "created") return; // only cancel unpaid orders

          await tx.order.update({
            where: { id: order.id },
            data: { status: "cancelled" },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: order.id,
              status: "cancelled",
              note: `Payment failed: ${paymentData.error_description || paymentData.error_reason || "Unknown error"}`,
            },
          });
        });
        logger.info(
          `[Payments] Order cancelled due to payment failure: ${razorpayOrderId}`,
        );
      }
    }

    return res.json({ received: true });
  } catch (err) {
    logger.error("[Payments] Webhook processing failed:", err.message);
    // Return 500 on infrastructure errors (DB failures, etc.) so Razorpay retries.
    // Business-logic errors (order not found, already paid) are handled above and return 200.
    const isInfraError =
      err.code?.startsWith?.("P") ||
      err.name === "PrismaClientKnownRequestError" ||
      err.name === "PrismaClientUnknownRequestError" ||
      err.message?.includes?.("connect");
    if (isInfraError) {
      return res.status(500).json({ error: "Internal server error" });
    }
    return res.json({ received: true });
  }
});

export default router;
