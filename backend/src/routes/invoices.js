import express from "express";
import crypto from "crypto";
import prisma from "../lib/prisma.js";
import logger from "../lib/logger.js";
import mixedAuth from "../middleware/mixedAuth.js";
import { generateInvoicePDF } from "../services/invoiceService.js";

const router = express.Router();

// Resolve who is allowed to see this order: authed owner/admin, OR a guest
// presenting the matching opaque guestToken (constant-time compared).
// Returns { ok: true } on success, { ok: false, status, error } otherwise.
// Always uses 404 for auth failures to avoid order-id enumeration.
function authorizeOrderAccess(req, order) {
  if (req.user) {
    if (order.userId !== req.user.id && req.user.role !== "admin") {
      return { ok: false, status: 404, error: "Order not found" };
    }
    return { ok: true };
  }

  const supplied = String(req.query.token || "");
  if (!order.guestToken || supplied.length !== order.guestToken.length) {
    return { ok: false, status: 404, error: "Order not found" };
  }
  try {
    if (
      !crypto.timingSafeEqual(
        Buffer.from(order.guestToken),
        Buffer.from(supplied),
      )
    ) {
      return { ok: false, status: 404, error: "Order not found" };
    }
  } catch {
    return { ok: false, status: 404, error: "Order not found" };
  }
  return { ok: true };
}

// ─── GET /api/invoices/:orderId — Invoice JSON ────────────────────────────
router.get("/:orderId", mixedAuth, async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, userId: true, guestToken: true },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });

    const auth = authorizeOrderAccess(req, order);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const invoice = await prisma.invoice.findUnique({ where: { orderId } });
    if (!invoice)
      return res.status(404).json({ error: "Invoice not yet generated" });

    res.json(invoice);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/invoices/:orderId/download — Stream PDF ────────────────────
router.get("/:orderId/download", mixedAuth, async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ error: "Order not found" });

    const auth = authorizeOrderAccess(req, order);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const invoice = await prisma.invoice.findUnique({ where: { orderId } });
    if (!invoice)
      return res.status(404).json({ error: "Invoice not yet generated" });

    const filename = `${invoice.invoiceNumber.replace(/\//g, "-")}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    await generateInvoicePDF({ invoice, order, res, prisma });
  } catch (err) {
    if (!res.headersSent) {
      logger.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  }
});

export default router;
