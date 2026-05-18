import express from "express";
import crypto from "crypto";
import Razorpay from "razorpay";
import prisma from "../lib/prisma.js";
import logger from "../lib/logger.js";
import { parsePagination } from "../lib/pagination.js";
import requireAuth from "../middleware/requireAuth.js";
import requireRole from "../middleware/requireRole.js";
import mixedAuth from "../middleware/mixedAuth.js";
import {
  orderCreationLimiter,
  guestTrackingLimiter,
} from "../middleware/rateLimiter.js";
import { sendOrderStatusEmail } from "../lib/emailService.js";
import { calculateOrderTaxes } from "../services/taxService.js";
import { calculateShipping } from "../services/shippingService.js";
import { createInvoiceRecord } from "../services/invoiceService.js";

const router = express.Router();

function round2(n) {
  return Math.round(n * 100) / 100;
}

const razorpay =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

const VALID_STATUSES = [
  "created",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "captured",
  "refunded",
  "return_requested",
  "return_approved",
  "returned",
];

// Valid status transitions — maps current status to allowed next statuses
// Manual status transitions via PATCH /:id/status.
// 'refunded' is NOT a manual option — use POST /:id/cancel which handles
// the actual Razorpay refund + stock restoration automatically.
// Return flow: `delivered` → `return_requested` (customer) → `return_approved`
// (admin) → `returned` → `refunded` (admin, automatic on wallet credit or
// Razorpay refund). Admin can bounce `return_requested` back to `delivered`
// by rejecting the RMA.
const ALLOWED_TRANSITIONS = {
  created: ["paid", "cancelled"],
  paid: ["processing", "cancelled"],
  captured: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: ["return_requested"],
  return_requested: ["return_approved", "delivered"],
  return_approved: ["returned"],
  returned: ["refunded"],
  cancelled: [],
  refunded: [],
};

// Per-route auth: most routes use `requireAuth`, but `/quote`, `POST /`, and
// `GET /:id` use `mixedAuth` so guests with a valid cart-session header (and
// for GET, a guest order token) can use them too.

// ─── POST /api/orders/quote — Calculate tax + shipping quote ────────────────
// Accepts both addressId (legacy, used for both billing+shipping) and the new
// billingAddressId + shippingAddressId pair. When sameAsShipping is true, the
// shipping address is used as the billing address too.
router.post("/quote", mixedAuth, async (req, res) => {
  const {
    addressId,
    billingAddressId,
    shippingAddressId,
    sameAsShipping,
    walletAmount,
    shippingAddress: inlineShippingAddress,
    billingAddress: inlineBillingAddress,
  } = req.body;

  try {
    let cart;
    let billingAddr; // either Prisma Address record or plain inline object
    let shippingAddr;

    if (req.user) {
      // ─── Authed path (existing behaviour) ──────────────────────────────
      cart = await prisma.cartSession.findFirst({
        where: { userId: req.user.id, expiresAt: { gt: new Date() } },
        include: { items: { orderBy: { addedAt: "asc" } } },
      });

      if (!cart || cart.items.length === 0) {
        return res.status(400).json({ error: "Cart is empty" });
      }

      // Resolve which address IDs to use
      const shipId = shippingAddressId || addressId;
      const billId = sameAsShipping ? shipId : billingAddressId || addressId;

      async function loadAddress(id) {
        if (!id) return null;
        const addr = await prisma.address.findUnique({ where: { id } });
        if (!addr || addr.userId !== req.user.id) return null;
        return addr;
      }

      billingAddr = await loadAddress(billId);
      shippingAddr = await loadAddress(shipId);
    } else {
      // ─── Guest path ────────────────────────────────────────────────────
      const cartToken = req.headers["x-cart-session"];
      if (!cartToken) return res.status(400).json({ error: "No cart session" });

      cart = await prisma.cartSession.findFirst({
        where: { guestToken: cartToken, expiresAt: { gt: new Date() } },
        include: { items: { orderBy: { addedAt: "asc" } } },
      });

      if (!cart || cart.items.length === 0) {
        return res.status(400).json({ error: "Cart is empty" });
      }

      if (!inlineShippingAddress || typeof inlineShippingAddress !== "object") {
        return res.status(400).json({ error: "Shipping address required" });
      }
      const ship = inlineShippingAddress;
      if (!ship.name || !ship.state || !ship.pincode) {
        return res.status(400).json({ error: "Shipping address required" });
      }

      // taxService/shippingService consume `state` and `pincode` — plain
      // objects with those keys work the same as Address records.
      shippingAddr = ship;
      billingAddr =
        sameAsShipping || !inlineBillingAddress ? ship : inlineBillingAddress;
    }

    const billingState = billingAddr?.state || "";
    const placeOfSupply = billingAddr?.state || "";

    const cartItems = cart.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    }));

    const taxResult = await calculateOrderTaxes({
      cartItems,
      billingState,
      prisma,
    });

    const totalWeightGrams = await (async () => {
      const productIds = cartItems.map((i) => i.productId);
      const products = await prisma.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, weightGrams: true },
      });
      const weightMap = Object.fromEntries(
        products.map((p) => [p.id, p.weightGrams || 500]),
      );
      return cartItems.reduce(
        (sum, i) => sum + (weightMap[i.productId] || 500) * i.quantity,
        0,
      );
    })();

    const shippingResult = await calculateShipping({
      subtotal: taxResult.subtotal,
      totalWeightGrams,
      isInterState: taxResult.isInterState,
      prisma,
    });

    const totalAmount = round2(
      taxResult.subtotal +
        taxResult.totalTax +
        shippingResult.shippingAmount +
        shippingResult.shippingTax,
    );

    // Wallet preview — cap `walletAmount` at min(balance, total). Guests have no wallet.
    let walletApplied = 0;
    let walletBalance = 0;
    if (req.user) {
      const wallet = await prisma.wallet.findUnique({
        where: { userId: req.user.id },
      });
      if (wallet) walletBalance = wallet.balance;
      if (walletAmount != null) {
        const raw = Number(walletAmount);
        if (Number.isFinite(raw) && raw >= 0) {
          walletApplied = Math.min(round2(raw), walletBalance, totalAmount);
        }
      }
    }
    const amountDue = round2(totalAmount - walletApplied);

    res.json({
      subtotal: taxResult.subtotal,
      isInterState: taxResult.isInterState,
      placeOfSupply,
      billingState,
      shippingState: shippingAddr?.state || "",
      sellerState: taxResult.sellerState,
      items: taxResult.items,
      totalCgst: taxResult.totalCgst,
      totalSgst: taxResult.totalSgst,
      totalIgst: taxResult.totalIgst,
      totalTax: taxResult.totalTax,
      shippingAmount: shippingResult.shippingAmount,
      shippingTax: shippingResult.shippingTax,
      isFreeShipping: shippingResult.isFreeShipping,
      totalAmount,
      walletBalance,
      walletApplied,
      amountDue,
    });
  } catch (err) {
    logger.error("[Orders] Quote failed:", err.message);
    res.status(500).json({ error: "Failed to calculate quote" });
  }
});

// ─── POST /api/orders — Create order from cart ──────────────────────────────
router.post("/", orderCreationLimiter, mixedAuth, async (req, res) => {
  // ─── Guest branch ────────────────────────────────────────────────────────
  if (!req.user) {
    return createGuestOrder(req, res);
  }

  const {
    addressId, // legacy: used for both shipping and billing
    shippingAddressId, // new: required
    billingAddressId, // new: required unless sameAsShipping
    sameAsShipping, // new: when true, billing = shipping
    notes,
    buyerGstin,
    walletAmount, // optional: wallet credit to apply at checkout
  } = req.body;

  try {
    // Resolve the effective address IDs (supports legacy + new contract)
    const shipId = shippingAddressId || addressId;
    const billId = sameAsShipping ? shipId : billingAddressId || addressId;

    if (!shipId) {
      return res.status(400).json({ error: "A delivery address is required" });
    }
    if (!billId) {
      return res.status(400).json({ error: "A billing address is required" });
    }

    const shippingAddr = await prisma.address.findUnique({
      where: { id: shipId },
    });
    if (!shippingAddr || shippingAddr.userId !== req.user.id) {
      return res.status(400).json({ error: "Delivery address not found" });
    }

    let billingAddr;
    if (billId === shipId) {
      billingAddr = shippingAddr;
    } else {
      billingAddr = await prisma.address.findUnique({ where: { id: billId } });
      if (!billingAddr || billingAddr.userId !== req.user.id) {
        return res.status(400).json({ error: "Billing address not found" });
      }
    }

    const billingState = billingAddr.state || "";

    function snapshot(a) {
      return JSON.stringify({
        label: a.label,
        line1: a.line1,
        line2: a.line2,
        city: a.city,
        state: a.state,
        pincode: a.pincode,
        country: a.country,
        companyName: a.companyName || "",
        gstin: a.gstin || "",
      });
    }
    const shippingAddress = snapshot(shippingAddr);
    const billingAddress = snapshot(billingAddr);
    // buyerGstin preference: explicit param > billing address GSTIN > empty
    const effectiveBuyerGstin = buyerGstin || billingAddr.gstin || "";

    // 1. Find user's cart with items
    const cart = await prisma.cartSession.findFirst({
      where: { userId: req.user.id, expiresAt: { gt: new Date() } },
      include: { items: { orderBy: { addedAt: "asc" } } },
    });

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    // P0-2: Idempotency — only reuse a recent 'created' order whose items match the current cart.
    // Expire stale 'created' orders older than 30 minutes to prevent abandoned orders from blocking new ones.
    const STALE_MINUTES = 30;
    const staleThreshold = new Date(Date.now() - STALE_MINUTES * 60 * 1000);

    // Cancel stale 'created' orders in the background (fire-and-forget)
    prisma.order
      .updateMany({
        where: {
          userId: req.user.id,
          status: "created",
          createdAt: { lt: staleThreshold },
        },
        data: { status: "cancelled" },
      })
      .catch((e) =>
        logger.warn("[Orders] Stale order cleanup failed:", e.message),
      );

    const existingOrder = await prisma.order.findFirst({
      where: {
        userId: req.user.id,
        status: "created",
        createdAt: { gte: staleThreshold },
      },
      include: { items: { orderBy: { id: "asc" } } },
      orderBy: { createdAt: "desc" },
    });

    if (existingOrder) {
      // Check if existing order items + addresses match current request.
      // Changing either address invalidates the reused order (different GST, different totals).
      const cartKey = cart.items
        .map((i) => `${i.productId}:${i.quantity}`)
        .sort()
        .join("|");
      const orderKey = existingOrder.items
        .map((i) => `${i.productId}:${i.quantity}`)
        .sort()
        .join("|");
      const reqAddrKey = `${shipId}|${billId}`;
      const existingAddrKey = `${existingOrder.shippingAddressId || ""}|${existingOrder.billingAddressId || ""}`;

      if (cartKey === orderKey && reqAddrKey === existingAddrKey) {
        // Cart + addresses match — return the existing pending order
        return res.status(200).json({
          orderId: existingOrder.id,
          razorpayOrderId: existingOrder.razorpayOrderId,
          key: process.env.RAZORPAY_KEY_ID,
          amount: Math.round(
            (existingOrder.totalAmount || existingOrder.amount) * 100,
          ),
          currency: "INR",
          subtotal: existingOrder.subtotal || existingOrder.amount,
          taxAmount: existingOrder.taxAmount || 0,
          shippingAmount: existingOrder.shippingAmount || 0,
          totalAmount: existingOrder.totalAmount || existingOrder.amount,
          reused: true,
        });
      }
      // Cart or addresses changed — cancel the stale order so a new one is created
      await prisma.order.update({
        where: { id: existingOrder.id },
        data: { status: "cancelled" },
      });
    }

    // 2. Calculate GST and shipping server-side
    const cartItems = cart.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    }));

    const taxResult = await calculateOrderTaxes({
      cartItems,
      billingState,
      prisma,
    });

    const totalWeightGrams = await (async () => {
      const productIds = cartItems.map((i) => i.productId);
      const products = await prisma.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, weightGrams: true },
      });
      const weightMap = Object.fromEntries(
        products.map((p) => [p.id, p.weightGrams || 500]),
      );
      return cartItems.reduce(
        (sum, i) => sum + (weightMap[i.productId] || 500) * i.quantity,
        0,
      );
    })();

    const shippingResult = await calculateShipping({
      subtotal: taxResult.subtotal,
      totalWeightGrams,
      isInterState: taxResult.isInterState,
      prisma,
    });

    const taxAmount = round2(taxResult.totalTax + shippingResult.shippingTax);
    const totalAmount = round2(
      taxResult.subtotal + taxAmount + shippingResult.shippingAmount,
    );

    // Wallet application — cap at min(balance, total). Never accept client-supplied balance.
    let walletApplied = 0;
    if (walletAmount != null) {
      const raw = Number(walletAmount);
      if (!Number.isFinite(raw) || raw < 0) {
        return res
          .status(400)
          .json({ error: "walletAmount must be a non-negative number" });
      }
      const wallet = await prisma.wallet.findUnique({
        where: { userId: req.user.id },
      });
      const balance = wallet?.balance ?? 0;
      walletApplied = Math.min(round2(raw), balance, totalAmount);
    }
    const amountDue = round2(totalAmount - walletApplied);
    const amountPaise = Math.round(amountDue * 100);

    const orderId = `order-${crypto.randomUUID()}`;
    const firstItem = cart.items[0];
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const taxItemMap = Object.fromEntries(
      taxResult.items.map((t) => [t.productId, t]),
    );

    const fullyPaidByWallet = amountDue === 0 && walletApplied > 0;

    // P0-3: Create order + items in DB transaction FIRST, then create Razorpay order
    let razorpayOrder;

    await prisma.$transaction(async (tx) => {
      // Stock validation inside transaction
      for (const item of cart.items) {
        const product = await tx.product.findUnique({
          where: { id: item.productId },
          select: { stock: true, name: true },
        });
        if (!product || product.stock < item.quantity) {
          const err = new Error(
            `Insufficient stock for ${product?.name || item.productName}`,
          );
          err.statusCode = 400;
          throw err;
        }
      }

      // Wallet debit (if applied) + idempotency via referenceId = orderId
      if (walletApplied > 0) {
        const { debitWallet } = await import("../services/walletService.js");
        await debitWallet(tx, req.user.id, walletApplied, "checkout_redeem", {
          orderId,
          referenceId: orderId,
          note: `Applied to order ${orderId}`,
        });
      }

      // If fully covered by wallet: skip Razorpay, go straight to 'paid' and
      // atomically decrement stock + clear cart + insert paid history row.
      const initialStatus = fullyPaidByWallet ? "paid" : "created";

      await tx.order.create({
        data: {
          id: orderId,
          razorpayOrderId: "", // placeholder — updated after Razorpay call (or stays empty for wallet-only)
          productId: firstItem.productId,
          productName: firstItem.productName,
          quantity: cart.items.reduce((sum, i) => sum + i.quantity, 0),
          amount: totalAmount,
          currency: "INR",
          status: initialStatus,
          selectedOptions: firstItem.selectedOptions,
          customerName: user?.name || "",
          customerEmail: user?.email || "",
          shippingAddress,
          shippingAddressId: shipId,
          billingAddress,
          billingAddressId: billId,
          notes: notes || "",
          userId: req.user.id,
          subtotal: taxResult.subtotal,
          taxAmount,
          shippingAmount: shippingResult.shippingAmount,
          totalAmount,
          walletApplied,
          buyerGstin: effectiveBuyerGstin,
          items: {
            create: cart.items.map((item) => {
              const t = taxItemMap[item.productId] || {};
              return {
                productId: item.productId,
                productName: item.productName,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                selectedOptions: item.selectedOptions,
                taxRate: t.gstRate || 0,
                hsnCode: t.hsnCode || "",
                taxableValue:
                  t.taxableValue || round2(item.quantity * item.unitPrice),
                cgstAmount: t.cgstAmount || 0,
                sgstAmount: t.sgstAmount || 0,
                igstAmount: t.igstAmount || 0,
              };
            }),
          },
          statusHistory: {
            create: fullyPaidByWallet
              ? [
                  { status: "created", note: "Order placed" },
                  {
                    status: "paid",
                    note: `Fully paid by wallet (₹${walletApplied.toFixed(2)})`,
                  },
                ]
              : {
                  status: "created",
                  note: notes ? `Order placed: ${notes}` : "Order placed",
                },
          },
        },
      });

      // For wallet-only orders: decrement stock + clear cart + earn loyalty in the same tx
      if (fullyPaidByWallet) {
        for (const item of cart.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { decrement: item.quantity } },
          });
        }
        await tx.cartItem.deleteMany({ where: { sessionId: cart.id } });

        // Loyalty earning (idempotent, gated on loyaltyEnabled)
        const { earnPointsForOrder } =
          await import("../services/loyaltyService.js");
        await earnPointsForOrder(tx, req.user.id, orderId, taxResult.subtotal);
      }
    });

    // Wallet-only path: skip Razorpay entirely, return success
    if (fullyPaidByWallet) {
      return res.status(201).json({
        orderId,
        razorpayOrderId: "",
        key: process.env.RAZORPAY_KEY_ID,
        amount: 0,
        amountPaise: 0,
        currency: "INR",
        subtotal: taxResult.subtotal,
        taxAmount,
        shippingAmount: shippingResult.shippingAmount,
        totalAmount,
        walletApplied,
        amountDue: 0,
        paid: true, // signal to frontend to skip Razorpay checkout modal
      });
    }

    // DB succeeded — now create Razorpay order for the remainder.
    const E2E_MODE =
      process.env.NODE_ENV !== "production" && process.env.E2E_MODE === "1";
    try {
      if (E2E_MODE) {
        razorpayOrder = { id: `order_e2e_${crypto.randomUUID().slice(0, 12)}` };
      } else {
        if (!razorpay) throw new Error("Razorpay is not configured");
        razorpayOrder = await razorpay.orders.create({
          amount: amountPaise,
          currency: "INR",
          receipt: orderId,
        });
      }

      await prisma.order.update({
        where: { id: orderId },
        data: { razorpayOrderId: razorpayOrder.id },
      });
    } catch (rpErr) {
      // Razorpay failed — roll back wallet debit + DB order
      logger.error(
        "[Orders] Razorpay order creation failed, rolling back:",
        rpErr.message,
      );
      let walletRollbackOk = true;
      if (walletApplied > 0) {
        try {
          await prisma.$transaction(async (tx) => {
            const { creditWallet } =
              await import("../services/walletService.js");
            await creditWallet(
              tx,
              req.user.id,
              walletApplied,
              "checkout_reverse",
              {
                orderId,
                referenceId: `reverse-${orderId}`,
                note: "Razorpay order creation failed — reversing wallet debit",
              },
            );
          });
        } catch (revErr) {
          walletRollbackOk = false;
          logger.error(
            "[Orders] Failed to reverse wallet debit after Razorpay failure:",
            revErr.message,
          );
        }
      }
      await prisma.orderItem.deleteMany({ where: { orderId } });
      await prisma.orderStatusHistory.deleteMany({ where: { orderId } });
      // Only wipe ledger entries when the reverse succeeded. When it failed,
      // the original debit must be preserved for admin/support reconciliation;
      // the FK on WalletLedger.orderId has onDelete: SetNull so deleting the
      // Order below unlinks (rather than orphans) those rows.
      if (walletRollbackOk) {
        await prisma.walletLedger.deleteMany({ where: { orderId } });
      }
      await prisma.order.delete({ where: { id: orderId } });
      return res
        .status(502)
        .json({ error: "Payment gateway unavailable. Please try again." });
    }

    // NOTE: Cart is NOT cleared here — cleared after successful payment
    // in /payments/verify and /payments/webhook

    res.status(201).json({
      orderId,
      razorpayOrderId: razorpayOrder.id,
      key: process.env.RAZORPAY_KEY_ID,
      amount: amountPaise,
      amountPaise,
      currency: "INR",
      subtotal: taxResult.subtotal,
      taxAmount,
      shippingAmount: shippingResult.shippingAmount,
      totalAmount,
      walletApplied,
      amountDue,
    });
  } catch (err) {
    if (err.statusCode === 400)
      return res.status(400).json({ error: err.message });
    logger.error("[Orders] Create failed:", err.message);
    res.status(500).json({ error: "Failed to create order" });
  }
});

// ─── GET /api/orders — Customer's orders (auth-only; guests have no history) ─
router.get("/", requireAuth, async (req, res) => {
  const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query);

  try {
    const where = { userId: req.user.id };
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: { items: true },
        orderBy: { createdAt: "desc" },
        skip,
        take: limitNum,
      }),
      prisma.order.count({ where }),
    ]);
    res.json({ orders, total, page: pageNum, limit: limitNum });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/orders/admin — Admin list all orders ──────────────────────────
router.get("/admin", requireAuth, requireRole("admin"), async (req, res) => {
  const { search, status } = req.query;
  const customerType = String(req.query.customerType || "all").toLowerCase();
  const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query);

  const where = {};
  if (status) where.status = status;
  if (search) {
    where.OR = [
      { id: { contains: search } },
      { customerName: { contains: search } },
      { customerEmail: { contains: search } },
    ];
  }
  if (customerType === "guest") where.isGuest = true;
  else if (customerType === "user" || customerType === "customer")
    where.isGuest = false;

  try {
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limitNum,
      }),
      prisma.order.count({ where }),
    ]);

    res.json({ orders, total, page: pageNum, limit: limitNum });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/orders/track — Public guest order lookup by opaque token ─────
// No auth. Rate-limited to deter token brute-force. Must be declared BEFORE
// the /:id route so Express does not capture "track" as an order id.
router.get("/track", guestTrackingLimiter, async (req, res) => {
  try {
    const supplied = String(req.query.token || "");
    // Guest tokens are exactly 16 random bytes hex-encoded → 32 lowercase hex chars.
    // Reject anything else outright before hitting the DB.
    if (supplied.length !== 32 || !/^[0-9a-f]+$/i.test(supplied)) {
      return res.status(404).json({ error: "Order not found" });
    }

    const order = await prisma.order.findUnique({
      where: { guestToken: supplied },
      include: {
        items: {
          select: { productName: true, quantity: true, unitPrice: true },
        },
        statusHistory: {
          orderBy: { createdAt: "asc" },
          select: { status: true, note: true, createdAt: true },
        },
      },
    });

    if (!order) return res.status(404).json({ error: "Order not found" });

    // Defence in depth — constant-time compare in addition to the hash-indexed
    // findUnique above. Safe because both buffers are guaranteed equal length
    // by the regex check above and the schema's fixed-width token format.
    try {
      if (
        !crypto.timingSafeEqual(
          Buffer.from(order.guestToken),
          Buffer.from(supplied),
        )
      ) {
        return res.status(404).json({ error: "Order not found" });
      }
    } catch {
      return res.status(404).json({ error: "Order not found" });
    }

    return res.json({
      id: order.id,
      status: order.status,
      createdAt: order.createdAt,
      customerName: order.customerName,
      items: order.items,
      subtotal: order.subtotal,
      taxAmount: order.taxAmount,
      shippingAmount: order.shippingAmount,
      totalAmount: order.totalAmount,
      currency: order.currency,
      statusHistory: order.statusHistory,
      isGuest: order.isGuest,
      // Invoice is only created on payment, so payment id presence is a fine proxy.
      hasInvoice: Boolean(order.razorpayPaymentId),
    });
  } catch (err) {
    logger.error("[Orders] Guest tracking failed:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/orders/:id — Order detail (auth users OR guest with token) ────
router.get("/:id", mixedAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!order) return res.status(404).json({ error: "Order not found" });

    if (req.user) {
      // Authed: must own it OR be admin. Use 404 for non-owner non-admin to
      // avoid order-id enumeration leaks.
      if (order.userId !== req.user.id && req.user.role !== "admin") {
        return res.status(404).json({ error: "Order not found" });
      }
    } else {
      // Guest: must provide matching guestToken (constant-time compare).
      const supplied = String(req.query.token || "");
      if (!order.guestToken || supplied.length !== order.guestToken.length) {
        return res.status(404).json({ error: "Order not found" });
      }
      try {
        if (
          !crypto.timingSafeEqual(
            Buffer.from(order.guestToken),
            Buffer.from(supplied),
          )
        ) {
          return res.status(404).json({ error: "Order not found" });
        }
      } catch {
        return res.status(404).json({ error: "Order not found" });
      }
    }

    res.json(order);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── PATCH /api/orders/:id/status — Admin update status ─────────────────────
router.patch(
  "/:id/status",
  requireAuth,
  requireRole("admin"),
  async (req, res) => {
    const { status, note } = req.body;

    if (!status || !VALID_STATUSES.includes(status)) {
      return res
        .status(400)
        .json({ error: `status must be one of: ${VALID_STATUSES.join(", ")}` });
    }

    try {
      const order = await prisma.order.findUnique({
        where: { id: req.params.id },
      });
      if (!order) return res.status(404).json({ error: "Order not found" });

      // Validate status transition
      const allowed = ALLOWED_TRANSITIONS[order.status] || [];
      if (!allowed.includes(status)) {
        return res.status(400).json({
          error: `Cannot transition from "${order.status}" to "${status}". Allowed: ${allowed.length ? allowed.join(", ") : "none (terminal status)"}`,
        });
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            status,
            note: note || "",
          },
        });

        return tx.order.update({
          where: { id: order.id },
          data: { status },
          include: {
            items: true,
            statusHistory: { orderBy: { createdAt: "asc" } },
          },
        });
      });

      // Auto-generate invoice when order is paid/captured (fail silently)
      if (["paid", "captured"].includes(status)) {
        try {
          await createInvoiceRecord({ orderId: order.id, prisma });
        } catch (invoiceErr) {
          logger.error(
            "[Orders] Invoice generation failed:",
            invoiceErr.message,
          );
        }
      }

      // Send status change email (fail silently)
      if (order.customerEmail) {
        try {
          await sendOrderStatusEmail({
            to: order.customerEmail,
            name: order.customerName || "Customer",
            order: updated,
            newStatus: status,
            note: note || "",
          });
        } catch (emailErr) {
          logger.error("[Orders] Status email failed:", emailErr.message);
        }
      }

      res.json(updated);
    } catch (err) {
      logger.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  },
);

// ─── POST /api/orders/:id/cancel — Cancel order (admin or customer) ────────
router.post("/:id/cancel", requireAuth, async (req, res) => {
  const { reason } = req.body;

  try {
    // Pre-read for auth/ownership check (outside transaction — read-only)
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      select: { userId: true },
    });

    if (!order) return res.status(404).json({ error: "Order not found" });

    const isAdmin = req.user.role === "admin";
    const isOwner = order.userId === req.user.id;

    if (!isAdmin && !isOwner) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const ADMIN_CANCELLABLE = ["created", "paid", "captured", "processing"];
    const CUSTOMER_CANCELLABLE = ["created"];
    const allowedStatuses = isAdmin ? ADMIN_CANCELLABLE : CUSTOMER_CANCELLABLE;

    // Phase 1: Atomically claim the cancellation inside a transaction.
    // Re-read the order to prevent race conditions (two concurrent cancel requests).
    const STOCK_DECREMENTED_STATUSES = ["paid", "captured", "processing"];
    let needsRefund = false;
    let razorpayPaymentId = null;
    let refundAmount = 0;
    let walletReturnAmount = 0;
    let customerEmail = "";
    let customerName = "";
    let cancelledOrderUserId = null;

    const updated = await prisma.$transaction(async (tx) => {
      // Re-read inside transaction — prevents concurrent cancellations
      const freshOrder = await tx.order.findUnique({
        where: { id: req.params.id },
        include: { items: true },
      });

      if (!freshOrder)
        throw Object.assign(new Error("Order not found"), { statusCode: 404 });

      if (!allowedStatuses.includes(freshOrder.status)) {
        const err = new Error(
          isAdmin
            ? `Cannot cancel order in "${freshOrder.status}" status`
            : "You can only cancel orders before payment",
        );
        err.statusCode = 400;
        throw err;
      }

      // Split the refund: wallet portion back to wallet, remainder via Razorpay.
      const totalPaid = freshOrder.totalAmount || freshOrder.amount;
      const walletPortion = freshOrder.walletApplied || 0;
      walletReturnAmount = walletPortion;
      refundAmount = Math.max(0, round2(totalPaid - walletPortion));

      // Razorpay refund only needed when stock was decremented AND there's a card payment on record
      needsRefund =
        STOCK_DECREMENTED_STATUSES.includes(freshOrder.status) &&
        !!freshOrder.razorpayPaymentId &&
        refundAmount > 0;
      razorpayPaymentId = freshOrder.razorpayPaymentId;
      customerEmail = freshOrder.customerEmail;
      customerName = freshOrder.customerName;
      cancelledOrderUserId = freshOrder.userId;

      // Reverse wallet debit (if any) inside this same tx — idempotent via referenceId
      if (walletPortion > 0 && freshOrder.userId) {
        const { creditWallet } = await import("../services/walletService.js");
        await creditWallet(
          tx,
          freshOrder.userId,
          walletPortion,
          "cancellation_refund",
          {
            orderId: freshOrder.id,
            referenceId: `reverse-${freshOrder.id}`,
            note: "Wallet credit refunded on order cancellation",
          },
        );
      }

      // Restore stock if it was already decremented
      const shouldRestoreStock = STOCK_DECREMENTED_STATUSES.includes(
        freshOrder.status,
      );
      if (shouldRestoreStock) {
        for (const item of freshOrder.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: freshOrder.id,
          status: "cancelled",
          note: [
            reason ? `Reason: ${reason}` : "Order cancelled",
            isAdmin ? "Cancelled by admin" : "Cancelled by customer",
            shouldRestoreStock ? "Stock restored" : null,
            walletReturnAmount > 0
              ? `Wallet refunded (₹${walletReturnAmount.toFixed(2)})`
              : null,
            needsRefund ? "Razorpay refund pending" : null,
          ]
            .filter(Boolean)
            .join(" | "),
        },
      });

      // Set to 'cancelled' atomically — a second concurrent request will see this
      // status on re-read and fail the allowedStatuses check above.
      return tx.order.update({
        where: { id: freshOrder.id },
        data: { status: "cancelled" },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: "asc" } },
        },
      });
    });

    // Phase 2: Issue Razorpay refund AFTER the transaction (order is now 'cancelled',
    // so a concurrent request cannot reach this point).
    let refundId = null;
    let finalStatus = "cancelled";

    if (needsRefund) {
      try {
        const amountPaise = Math.round(refundAmount * 100);
        if (!razorpay) throw new Error("Razorpay is not configured");
        const refund = await razorpay.payments.refund(razorpayPaymentId, {
          amount: amountPaise,
        });
        refundId = refund.id;
        finalStatus = "refunded";

        await prisma.$transaction(async (tx) => {
          await tx.orderStatusHistory.create({
            data: {
              orderId: updated.id,
              status: "refunded",
              note: `Refund ID: ${refundId} (₹${refundAmount.toFixed(2)} to card${walletReturnAmount > 0 ? `; ₹${walletReturnAmount.toFixed(2)} to wallet` : ""})`,
            },
          });
          await tx.order.update({
            where: { id: updated.id },
            data: { status: "refunded" },
          });
        });

        updated.status = "refunded";
      } catch (refundErr) {
        logger.error(
          "[Orders] Razorpay refund failed after cancellation:",
          refundErr.message,
        );

        await prisma.orderStatusHistory.create({
          data: {
            orderId: updated.id,
            status: "cancelled",
            note: `Razorpay refund attempt failed: ${refundErr.message || "Payment gateway error"}. Manual refund required.${walletReturnAmount > 0 ? ` (Wallet portion of ₹${walletReturnAmount.toFixed(2)} was already refunded.)` : ""}`,
          },
        });
      }
    } else if (walletReturnAmount > 0 && cancelledOrderUserId) {
      // Wallet-only refund (no Razorpay payment) — still promote to 'refunded'
      finalStatus = "refunded";
      await prisma.$transaction(async (tx) => {
        await tx.orderStatusHistory.create({
          data: {
            orderId: updated.id,
            status: "refunded",
            note: `Wallet credit refunded (₹${walletReturnAmount.toFixed(2)})`,
          },
        });
        await tx.order.update({
          where: { id: updated.id },
          data: { status: "refunded" },
        });
      });
      updated.status = "refunded";
    }

    // Send cancellation/refund email (fail silently)
    if (customerEmail) {
      try {
        await sendOrderStatusEmail({
          to: customerEmail,
          name: customerName || "Customer",
          order: updated,
          newStatus: finalStatus,
          note: refundId ? `Refund ID: ${refundId}` : reason || "",
        });
      } catch (emailErr) {
        logger.error("[Orders] Cancel email failed:", emailErr.message);
      }
    }

    res.json(updated);
  } catch (err) {
    // Handle known status code errors from inside the transaction
    if (err.statusCode === 404)
      return res.status(404).json({ error: err.message });
    if (err.statusCode === 400)
      return res.status(400).json({ error: err.message });

    logger.error("[Orders] Cancel failed:", err.message);
    res.status(500).json({ error: "Failed to cancel order" });
  }
});

// ─── Guest order creation helper ────────────────────────────────────────────
// Mirrors the auth-path POST / logic but:
// • Loads cart by guestToken header (no userId)
// • Accepts inline shippingAddress + (optional) billingAddress objects
// • Persists Order with userId=null, isGuest=true, guestEmail/Phone/Name/Token
// • No wallet, no loyalty, no idempotency-by-userId — guests don't have those
async function createGuestOrder(req, res) {
  const {
    guest,
    shippingAddress,
    billingAddress,
    sameAsShipping,
    buyerGstin = "",
    notes = "",
  } = req.body;

  try {
    // 1. Validate guest contact
    if (!guest || typeof guest !== "object") {
      return res.status(400).json({ error: "Guest contact required" });
    }
    const { name, email, phone } = guest;
    if (!name || !email || !phone) {
      return res
        .status(400)
        .json({ error: "Guest name, email and phone are required" });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Invalid email" });
    }

    // 2. Validate shipping address
    if (
      !shippingAddress ||
      !shippingAddress.line1 ||
      !shippingAddress.city ||
      !shippingAddress.state ||
      !shippingAddress.pincode
    ) {
      return res
        .status(400)
        .json({ error: "Complete shipping address required" });
    }
    const shipAddr = shippingAddress;
    const billAddr =
      sameAsShipping || !billingAddress ? shipAddr : billingAddress;

    // 3. Load guest cart
    const cartToken = req.headers["x-cart-session"];
    if (!cartToken) {
      return res.status(400).json({ error: "No cart session" });
    }
    const cart = await prisma.cartSession.findFirst({
      where: { guestToken: cartToken, expiresAt: { gt: new Date() } },
      include: { items: { orderBy: { addedAt: "asc" } } },
    });
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    // 4. Compute tax + shipping (services accept plain {state, pincode, …})
    const billingState = billAddr.state || "";

    const cartItems = cart.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    }));

    const taxResult = await calculateOrderTaxes({
      cartItems,
      billingState,
      prisma,
    });

    const totalWeightGrams = await (async () => {
      const productIds = cartItems.map((i) => i.productId);
      const products = await prisma.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, weightGrams: true },
      });
      const weightMap = Object.fromEntries(
        products.map((p) => [p.id, p.weightGrams || 500]),
      );
      return cartItems.reduce(
        (sum, i) => sum + (weightMap[i.productId] || 500) * i.quantity,
        0,
      );
    })();

    const shippingResult = await calculateShipping({
      subtotal: taxResult.subtotal,
      totalWeightGrams,
      isInterState: taxResult.isInterState,
      prisma,
    });

    const taxAmount = round2(taxResult.totalTax + shippingResult.shippingTax);
    const totalAmount = round2(
      taxResult.subtotal + taxAmount + shippingResult.shippingAmount,
    );
    const amountPaise = Math.round(totalAmount * 100);

    if (!razorpay) {
      return res.status(503).json({ error: "Payments not configured" });
    }

    // 5. Snapshot the inline addresses (mirror the auth path's snapshot shape).
    function snapshot(a) {
      return JSON.stringify({
        label: a.label || "",
        name: a.name || "",
        phone: a.phone || "",
        line1: a.line1 || "",
        line2: a.line2 || "",
        city: a.city || "",
        state: a.state || "",
        pincode: a.pincode || "",
        country: a.country || "",
        companyName: a.companyName || "",
        gstin: a.gstin || "",
      });
    }
    const shippingAddressJson = snapshot(shipAddr);
    const billingAddressJson = snapshot(billAddr);
    const effectiveBuyerGstin = buyerGstin || billAddr.gstin || "";

    // 6. Generate IDs and create Razorpay order BEFORE DB insert.
    // Guest orders have no idempotency key (no userId), so the auth-path
    // "DB-first then Razorpay" pattern doesn't apply the same way; we keep
    // the simpler "Razorpay then DB; on DB failure, leave Razorpay order
    // dangling" tradeoff for now (a future cleanup job can sweep these).
    const guestToken = crypto.randomBytes(16).toString("hex");
    const orderId = `order-${crypto.randomUUID()}`;
    const taxItemMap = Object.fromEntries(
      taxResult.items.map((t) => [t.productId, t]),
    );

    const E2E_MODE =
      process.env.NODE_ENV !== "production" && process.env.E2E_MODE === "1";
    let razorpayOrder;
    try {
      if (E2E_MODE) {
        razorpayOrder = {
          id: `order_e2e_${crypto.randomUUID().slice(0, 12)}`,
        };
      } else {
        razorpayOrder = await razorpay.orders.create({
          amount: amountPaise,
          currency: "INR",
          receipt: orderId,
          notes: { guest: "true", guestEmail: email },
        });
      }
    } catch (rpErr) {
      logger.error(
        "[Orders] Guest Razorpay order creation failed:",
        rpErr.message,
      );
      return res
        .status(502)
        .json({ error: "Payment gateway unavailable. Please try again." });
    }

    const firstItem = cart.items[0];
    const order = await prisma.order.create({
      data: {
        id: orderId,
        razorpayOrderId: razorpayOrder.id,
        productId: firstItem.productId,
        productName: firstItem.productName,
        quantity: cart.items.reduce((sum, i) => sum + i.quantity, 0),
        amount: totalAmount,
        currency: "INR",
        status: "created",
        selectedOptions: firstItem.selectedOptions || "{}",
        customerName: name,
        customerEmail: email,
        shippingAddress: shippingAddressJson,
        billingAddress: billingAddressJson,
        notes,
        buyerGstin: effectiveBuyerGstin,
        subtotal: taxResult.subtotal,
        taxAmount,
        shippingAmount: shippingResult.shippingAmount,
        totalAmount,
        userId: null,
        isGuest: true,
        guestEmail: email,
        guestPhone: phone,
        guestName: name,
        guestToken,
        items: {
          create: cart.items.map((item) => {
            const t = taxItemMap[item.productId] || {};
            return {
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              selectedOptions: item.selectedOptions,
              taxRate: t.gstRate || 0,
              hsnCode: t.hsnCode || "",
              taxableValue:
                t.taxableValue || round2(item.quantity * item.unitPrice),
              cgstAmount: t.cgstAmount || 0,
              sgstAmount: t.sgstAmount || 0,
              igstAmount: t.igstAmount || 0,
            };
          }),
        },
        statusHistory: {
          create: { status: "created", note: "Guest checkout" },
        },
      },
      include: { items: true },
    });

    return res.status(201).json({
      order,
      razorpayOrderId: razorpayOrder.id,
      guestToken,
      key: process.env.RAZORPAY_KEY_ID,
      amount: amountPaise,
      amountPaise,
      currency: "INR",
      subtotal: taxResult.subtotal,
      taxAmount,
      shippingAmount: shippingResult.shippingAmount,
      totalAmount,
    });
  } catch (err) {
    logger.error("[Orders] Guest create failed:", err.message);
    return res.status(500).json({ error: "Failed to create order" });
  }
}

export default router;
