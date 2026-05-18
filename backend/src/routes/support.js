import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import optionalAuth from '../middleware/optionalAuth.js';
import { supportMessageLimiter, orderLookupLimiter } from '../middleware/rateLimiter.js';
import { isOpen } from '../lib/businessHours.js';

const router = express.Router();
const adminOnly = [requireAuth, requireRole('admin')];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_STATUS = ['new', 'read', 'replied'];

// ─── POST /api/support/messages — public ─────────────────────────────────────
// Submit a support message. Captures session + optional user + marks offline
// flag when outside configured business hours.
router.post('/messages', supportMessageLimiter, optionalAuth, async (req, res) => {
  try {
    const { sessionId, name, email, phone, subject, message, orderId } = req.body;

    if (!message || String(message).trim().length < 5) {
      return res.status(400).json({ error: 'Message must be at least 5 characters' });
    }
    if (String(message).length > 5000) {
      return res.status(400).json({ error: 'Message must be 5000 characters or less' });
    }
    const safeEmail = String(email || '').trim().toLowerCase();
    if (safeEmail && !EMAIL_RE.test(safeEmail)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Determine offline state from current business hours
    const settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
    const online = isOpen(
      settings?.businessHoursSchedule || '[]',
      settings?.businessTimezone || 'Asia/Kolkata',
    );

    const created = await prisma.supportMessage.create({
      data: {
        sessionId: String(sessionId || '').slice(0, 100),
        userId: req.user?.id || null,
        name: String(name || '').slice(0, 100),
        email: safeEmail.slice(0, 254),
        phone: String(phone || '').slice(0, 30),
        subject: String(subject || '').slice(0, 200),
        message: String(message).slice(0, 5000),
        orderId: String(orderId || '').slice(0, 64),
        offline: !online,
        status: 'new',
      },
    });

    res.status(201).json({
      id: created.id,
      offline: created.offline,
      // Human-readable confirmation copy the widget can show
      confirmation: online
        ? "Thanks! We've got your message — a team member will reply by email soon."
        : "Thanks! Our team is offline right now, but we've saved your message and will reply during business hours.",
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/support/order-status — public ─────────────────────────────────
// Look up an order by ID + matching customerEmail. Returns safe subset only.
router.post('/order-status', orderLookupLimiter, async (req, res) => {
  try {
    const { orderId, email } = req.body;
    if (!orderId || !email) {
      return res.status(400).json({ error: 'Order ID and email are required' });
    }
    const safeEmail = String(email).trim().toLowerCase();
    if (!EMAIL_RE.test(safeEmail)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    const order = await prisma.order.findUnique({
      where: { id: String(orderId) },
      include: { items: { select: { productName: true, quantity: true } } },
    });

    // Generic error — never leak whether the order exists or the email is wrong
    const notFound = { error: 'We could not find an order matching those details.' };
    if (!order) return res.status(404).json(notFound);
    if (order.customerEmail.toLowerCase() !== safeEmail) return res.status(404).json(notFound);

    res.json({
      id: order.id,
      status: order.status,
      createdAt: order.createdAt,
      currency: order.currency,
      total: order.totalAmount || order.amount,
      items: order.items.map(i => ({ name: i.productName, quantity: i.quantity })),
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/support/status — public: bot config + business hours ───────────
router.get('/status', async (_req, res) => {
  try {
    const s = await prisma.storeSettings.findUnique({
      where: { id: 'default' },
      select: {
        botEnabled: true,
        botGreeting: true,
        botMenuOptions: true,
        businessHours: true,
        businessHoursSub: true,
        businessHoursSchedule: true,
        businessTimezone: true,
        faqItems: true,
      },
    });
    const online = isOpen(
      s?.businessHoursSchedule || '[]',
      s?.businessTimezone || 'Asia/Kolkata',
    );
    res.json({
      enabled: s?.botEnabled ?? true,
      greeting: s?.botGreeting ?? 'Hi! How can we help today?',
      menuOptions: s?.botMenuOptions ?? '[]',
      faqItems: s?.faqItems ?? '[]',
      businessHours: s?.businessHours ?? '',
      businessHoursSub: s?.businessHoursSub ?? '',
      timezone: s?.businessTimezone ?? 'Asia/Kolkata',
      online,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/support/messages — admin inbox ─────────────────────────────────
router.get('/messages', adminOnly, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = {};
    if (req.query.status && VALID_STATUS.includes(req.query.status)) where.status = req.query.status;
    if (req.query.offline === 'true')  where.offline = true;
    if (req.query.offline === 'false') where.offline = false;

    const [messages, total, counts] = await Promise.all([
      prisma.supportMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.supportMessage.count({ where }),
      prisma.supportMessage.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const byStatus = { new: 0, read: 0, replied: 0 };
    for (const row of counts) if (row.status in byStatus) byStatus[row.status] = row._count._all;

    res.json({ messages, total, page, pages: Math.ceil(total / limit) || 1, counts: byStatus });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /api/support/messages/:id — admin: update status ──────────────────
router.patch('/messages/:id', adminOnly, async (req, res) => {
  try {
    const { status } = req.body;
    if (!VALID_STATUS.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_STATUS.join(', ')}` });
    }
    const data = { status };
    if (status === 'read')    data.readAt    = new Date();
    if (status === 'replied') data.repliedAt = new Date();

    const updated = await prisma.supportMessage.update({
      where: { id: req.params.id },
      data,
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    res.json(updated);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Message not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DELETE /api/support/messages/:id — admin ────────────────────────────────
router.delete('/messages/:id', adminOnly, async (req, res) => {
  try {
    await prisma.supportMessage.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Message not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
