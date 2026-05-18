import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import { creditWallet } from '../services/walletService.js';

const router = express.Router();
router.use(requireAuth);

const VALID_REASONS = ['wrong_item', 'damaged', 'not_as_described', 'other'];
const VALID_REFUND_METHODS = ['wallet', 'razorpay'];
const VALID_STATUSES = ['pending', 'approved', 'rejected', 'received', 'completed'];
const IMAGE_URL_RE = /^https?:\/\/\S+$/;

function safeParse(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

// ─── POST /api/returns — customer: request a return on a delivered order ────

router.post('/', async (req, res) => {
  try {
    const { orderId, reason, description, items, images } = req.body;

    if (!orderId) return res.status(400).json({ error: 'orderId is required' });
    if (!VALID_REASONS.includes(reason)) {
      return res.status(400).json({ error: `reason must be one of: ${VALID_REASONS.join(', ')}` });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items must be a non-empty array' });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.userId !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
    if (order.status !== 'delivered') {
      return res.status(400).json({ error: 'Returns are only allowed for delivered orders' });
    }

    // Validate item references + quantities against order items
    const orderItemMap = Object.fromEntries(order.items.map(i => [i.id, i]));
    for (const it of items) {
      const oi = orderItemMap[it.orderItemId];
      if (!oi) return res.status(400).json({ error: `Invalid orderItemId: ${it.orderItemId}` });
      const qty = Number(it.quantity);
      if (!Number.isFinite(qty) || qty < 1 || qty > oi.quantity) {
        return res.status(400).json({ error: `Invalid quantity for item ${it.orderItemId} (max ${oi.quantity})` });
      }
    }

    const imgArr = Array.isArray(images)
      ? images.filter(s => typeof s === 'string' && IMAGE_URL_RE.test(s)).slice(0, 10)
      : [];

    // Create the request + transition order status atomically
    const created = await prisma.$transaction(async (tx) => {
      // Guard: ensure order still in delivered state (race with another return request)
      const stillDelivered = await tx.order.findFirst({
        where: { id: orderId, status: 'delivered' },
        select: { id: true },
      });
      if (!stillDelivered) {
        throw Object.assign(new Error('Order is no longer in delivered state'), { statusCode: 400 });
      }

      const rr = await tx.returnRequest.create({
        data: {
          orderId,
          userId: req.user.id,
          reason,
          description: String(description || '').slice(0, 2000),
          itemsJson: JSON.stringify(items.map(it => ({ orderItemId: it.orderItemId, quantity: Number(it.quantity) }))),
          images: JSON.stringify(imgArr),
          status: 'pending',
        },
      });

      await tx.orderStatusHistory.create({
        data: { orderId, status: 'return_requested', note: `Return requested (${reason})` },
      });
      await tx.order.update({
        where: { id: orderId },
        data: { status: 'return_requested' },
      });

      return rr;
    });

    res.status(201).json(created);
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/returns — customer: own requests, or admin: all (with ?all) ───

router.get('/', async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const isAdmin = req.user.role === 'admin';

    const where = {};
    if (!isAdmin) where.userId = req.user.id;
    else if (req.query.all !== 'true') where.userId = req.user.id;
    if (req.query.status && VALID_STATUSES.includes(req.query.status)) where.status = req.query.status;

    const [requests, total, counts] = await Promise.all([
      prisma.returnRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          user:  { select: { id: true, name: true, email: true } },
          order: { select: { id: true, status: true, totalAmount: true, amount: true, createdAt: true } },
        },
      }),
      prisma.returnRequest.count({ where }),
      isAdmin
        ? prisma.returnRequest.groupBy({ by: ['status'], _count: { _all: true } })
        : Promise.resolve([]),
    ]);

    const byStatus = Object.fromEntries(VALID_STATUSES.map(s => [s, 0]));
    for (const row of counts) if (row.status in byStatus) byStatus[row.status] = row._count._all;

    res.json({
      requests: requests.map(r => ({ ...r, items: safeParse(r.itemsJson, []), imagesList: safeParse(r.images, []) })),
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      counts: isAdmin ? byStatus : undefined,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/returns/:id ────────────────────────────────────────────────────

router.get('/:id', async (req, res) => {
  try {
    const rr = await prisma.returnRequest.findUnique({
      where: { id: req.params.id },
      include: {
        user:  { select: { id: true, name: true, email: true } },
        order: { select: { id: true, status: true, totalAmount: true, amount: true, currency: true, walletApplied: true, customerEmail: true, items: true } },
      },
    });
    if (!rr) return res.status(404).json({ error: 'Return request not found' });
    if (rr.userId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json({ ...rr, items: safeParse(rr.itemsJson, []), imagesList: safeParse(rr.images, []) });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /api/returns/:id/approve — admin approves + refunds to wallet ────
// body: { refundAmount, refundMethod: 'wallet'|'razorpay', note }

router.patch('/:id/approve', requireRole('admin'), async (req, res) => {
  try {
    const { refundAmount, refundMethod = 'wallet', note } = req.body;

    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt < 0) {
      return res.status(400).json({ error: 'refundAmount must be a non-negative number' });
    }
    if (!VALID_REFUND_METHODS.includes(refundMethod)) {
      return res.status(400).json({ error: `refundMethod must be one of: ${VALID_REFUND_METHODS.join(', ')}` });
    }
    // Razorpay refund path is not yet implemented (see TODO below). Reject at
    // the API boundary so callers don't get a success response for a no-op.
    if (refundMethod === 'razorpay') {
      return res.status(501).json({ error: 'Razorpay refunds are not yet implemented. Use refundMethod: "wallet".' });
    }

    const rr = await prisma.returnRequest.findUnique({
      where: { id: req.params.id },
      include: { order: true },
    });
    if (!rr) return res.status(404).json({ error: 'Return request not found' });
    if (rr.status !== 'pending') {
      return res.status(400).json({ error: `Cannot approve a return in "${rr.status}" status` });
    }
    if (rr.order.status !== 'return_requested') {
      return res.status(400).json({ error: `Order must be in return_requested state (currently: ${rr.order.status})` });
    }

    // Cap refund at order total
    const maxRefund = (rr.order.totalAmount || rr.order.amount) - (await refundedSoFar(rr.orderId));
    if (amt > maxRefund + 0.01) {
      return res.status(400).json({ error: `refundAmount exceeds refundable amount (max ₹${maxRefund.toFixed(2)})` });
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Update return request
      const rrUpdated = await tx.returnRequest.update({
        where: { id: rr.id },
        data: {
          status: 'approved',
          refundAmount: amt,
          refundMethod,
          reviewedBy: req.user.id,
          reviewedAt: new Date(),
        },
      });

      // Advance order status: return_requested → return_approved → returned → refunded
      await tx.orderStatusHistory.createMany({
        data: [
          { orderId: rr.orderId, status: 'return_approved', note: note || `Return approved — refund ₹${amt.toFixed(2)} to ${refundMethod}` },
          { orderId: rr.orderId, status: 'returned',        note: 'Items marked returned' },
        ],
      });
      await tx.order.update({ where: { id: rr.orderId }, data: { status: 'returned' } });

      // Credit wallet immediately on wallet-method refunds (idempotent via referenceId)
      if (refundMethod === 'wallet' && amt > 0) {
        await creditWallet(tx, rr.userId, amt, 'return_refund', {
          orderId: rr.orderId,
          referenceId: rr.id,
          note: `Refund from return request ${rr.id}`,
          createdBy: req.user.id,
        });
        // Wallet path: mark order fully refunded
        await tx.orderStatusHistory.create({
          data: { orderId: rr.orderId, status: 'refunded', note: `Refunded ₹${amt.toFixed(2)} to wallet` },
        });
        await tx.order.update({ where: { id: rr.orderId }, data: { status: 'refunded' } });
      }

      return rrUpdated;
    });

    // TODO: razorpay refund path — needs a razorpay payment id and the same
    //       razorpay client already used in orders.js. Left as follow-up so the
    //       wallet path (the most common case) ships first without pulling in
    //       the full Razorpay client dependency from this file.
    res.json(updated);
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /api/returns/:id/reject — admin rejects ──────────────────────────

router.patch('/:id/reject', requireRole('admin'), async (req, res) => {
  try {
    const { rejectionReason } = req.body;

    const rr = await prisma.returnRequest.findUnique({ where: { id: req.params.id } });
    if (!rr) return res.status(404).json({ error: 'Return request not found' });
    if (rr.status !== 'pending') {
      return res.status(400).json({ error: `Cannot reject a return in "${rr.status}" status` });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const rrUpdated = await tx.returnRequest.update({
        where: { id: rr.id },
        data: {
          status: 'rejected',
          rejectionReason: String(rejectionReason || '').slice(0, 500),
          reviewedBy: req.user.id,
          reviewedAt: new Date(),
        },
      });
      await tx.orderStatusHistory.create({
        data: { orderId: rr.orderId, status: 'delivered', note: `Return rejected: ${rejectionReason || 'No reason given'}` },
      });
      await tx.order.update({ where: { id: rr.orderId }, data: { status: 'delivered' } });
      return rrUpdated;
    });

    res.json(updated);
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── helpers ─────────────────────────────────────────────────────────────────

async function refundedSoFar(orderId) {
  const rows = await prisma.returnRequest.findMany({
    where: { orderId, status: { in: ['approved', 'received', 'completed'] } },
    select: { refundAmount: true },
  });
  return rows.reduce((sum, r) => sum + (r.refundAmount || 0), 0);
}

export default router;
