import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireB2B from '../middleware/requireB2B.js';
import { enquiryLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Every route requires the caller to be authenticated AND flagged as B2B.
// `requireB2B` reads `isB2B` from the JWT claim, so no DB lookup on the hot path.
router.use(requireAuth, requireB2B);

function safeParse(str, fallback = []) {
  try { return JSON.parse(str); } catch { return fallback; }
}

// ─── GET /api/b2b/new-products ───────────────────────────────────────────────
// Lists active products ordered by createdAt desc. Each product carries an
// `isNew` flag derived from the requester's `lastNewProductsVisitAt`.
router.get('/new-products', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { lastNewProductsVisitAt: true, createdAt: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const watermark = user.lastNewProductsVisitAt || user.createdAt;

    const where = { status: 'active' };
    const [total, rows] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true, name: true, slug: true, images: true, basePrice: true,
          unit: true, createdAt: true, subcategoryId: true,
          subcategory: { select: { name: true, slug: true, categoryId: true } },
        },
      }),
    ]);

    const products = rows.map((p) => ({
      ...p,
      images: safeParse(p.images, []),
      isNew: new Date(p.createdAt) > new Date(watermark),
    }));

    res.json({
      products,
      total,
      page,
      pages: Math.ceil(total / limit),
      lastVisitAt: user.lastNewProductsVisitAt,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/b2b/new-products/unread-count ──────────────────────────────────
router.get('/new-products/unread-count', async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { lastNewProductsVisitAt: true, createdAt: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const watermark = user.lastNewProductsVisitAt || user.createdAt;
    const count = await prisma.product.count({
      where: { status: 'active', createdAt: { gt: watermark } },
    });

    res.json({ count });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/b2b/new-products/mark-read ────────────────────────────────────
router.post('/new-products/mark-read', async (req, res) => {
  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: { lastNewProductsVisitAt: new Date() },
    });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'User not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/b2b/enquiries ─────────────────────────────────────────────────
router.post('/enquiries', enquiryLimiter, async (req, res) => {
  const { type, subject, message, items, targetDate } = req.body;

  if (!['quote', 'bulk'].includes(type)) {
    return res.status(400).json({ error: 'type must be "quote" or "bulk"' });
  }
  if (!subject || typeof subject !== 'string' || subject.trim().length === 0) {
    return res.status(400).json({ error: 'subject is required' });
  }
  if (subject.length > 200) {
    return res.status(400).json({ error: 'subject must not exceed 200 characters' });
  }
  if (message !== undefined && typeof message !== 'string') {
    return res.status(400).json({ error: 'message must be a string' });
  }
  if (message && message.length > 5000) {
    return res.status(400).json({ error: 'message must not exceed 5000 characters' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items must contain at least one product' });
  }
  if (items.length > 50) {
    return res.status(400).json({ error: 'items must not exceed 50 entries' });
  }

  // Validate items shape: {productId, quantity, notes?}
  for (const it of items) {
    if (!it || typeof it.productId !== 'string' || !it.productId) {
      return res.status(400).json({ error: 'each item requires a productId' });
    }
    const qty = Number(it.quantity);
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ error: 'each item requires a positive integer quantity' });
    }
    if (it.notes !== undefined && typeof it.notes !== 'string') {
      return res.status(400).json({ error: 'item notes must be a string' });
    }
  }

  // Bulk-type enquiries must have a target date and exactly one line item
  let parsedTarget = null;
  if (targetDate) {
    const d = new Date(targetDate);
    if (Number.isNaN(d.getTime())) {
      return res.status(400).json({ error: 'targetDate is invalid' });
    }
    parsedTarget = d;
  }
  if (type === 'bulk') {
    if (items.length !== 1) {
      return res.status(400).json({ error: 'bulk enquiries must reference exactly one product' });
    }
    if (!parsedTarget) {
      return res.status(400).json({ error: 'bulk enquiries require a targetDate' });
    }
  }

  try {
    // Resolve product names so we have a snapshot (products may be deleted later)
    const productIds = [...new Set(items.map((i) => i.productId))];
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true },
    });
    const nameMap = new Map(products.map((p) => [p.id, p.name]));
    // Reject if any referenced product does not exist
    const missing = productIds.filter((pid) => !nameMap.has(pid));
    if (missing.length > 0) {
      return res.status(400).json({ error: `Unknown productId(s): ${missing.join(', ')}` });
    }

    const snapshot = items.map((i) => ({
      productId: i.productId,
      productName: nameMap.get(i.productId) || '',
      quantity: Math.floor(Number(i.quantity)),
      notes: (i.notes || '').toString().slice(0, 500),
    }));

    const created = await prisma.enquiry.create({
      data: {
        userId: req.user.id,
        type,
        subject: subject.trim().slice(0, 200),
        message: (message || '').toString(),
        items: JSON.stringify(snapshot),
        targetDate: parsedTarget,
      },
    });

    res.status(201).json({ ...created, items: snapshot });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/b2b/enquiries ──────────────────────────────────────────────────
router.get('/enquiries', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const where = { userId: req.user.id };
  if (req.query.type && ['quote', 'bulk'].includes(req.query.type)) where.type = req.query.type;
  if (req.query.status && ['pending', 'responded', 'closed'].includes(req.query.status)) where.status = req.query.status;

  try {
    const [total, rows] = await Promise.all([
      prisma.enquiry.count({ where }),
      prisma.enquiry.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    ]);
    const enquiries = rows.map((e) => ({ ...e, items: safeParse(e.items, []) }));
    res.json({ enquiries, total, page, limit });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/b2b/enquiries/:id ──────────────────────────────────────────────
router.get('/enquiries/:id', async (req, res) => {
  try {
    const enquiry = await prisma.enquiry.findUnique({ where: { id: req.params.id } });
    if (!enquiry || enquiry.userId !== req.user.id) {
      return res.status(404).json({ error: 'Enquiry not found' });
    }
    res.json({ ...enquiry, items: safeParse(enquiry.items, []) });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/b2b/announcements ──────────────────────────────────────────────
router.get('/announcements', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const now = new Date();
  const where = {
    audience: { in: ['b2b', 'all'] },
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    publishedAt: { lte: now },
  };

  try {
    const [total, rows] = await Promise.all([
      prisma.announcement.count({ where }),
      prisma.announcement.findMany({
        where,
        orderBy: { publishedAt: 'desc' },
        skip,
        take: limit,
        include: {
          reads: { where: { userId: req.user.id }, select: { readAt: true } },
        },
      }),
    ]);

    const announcements = rows.map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      audience: a.audience,
      publishedAt: a.publishedAt,
      expiresAt: a.expiresAt,
      read: a.reads.length > 0,
      readAt: a.reads[0]?.readAt || null,
    }));

    res.json({ announcements, total, page, limit });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/b2b/announcements/unread-count ─────────────────────────────────
router.get('/announcements/unread-count', async (req, res) => {
  const now = new Date();
  try {
    const [total, readCount] = await Promise.all([
      prisma.announcement.count({
        where: {
          audience: { in: ['b2b', 'all'] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          publishedAt: { lte: now },
        },
      }),
      prisma.announcementRead.count({ where: { userId: req.user.id } }),
    ]);
    // A read row can exist for an announcement that has since expired; that's
    // acceptable — the worst case is a slightly higher unread count, never
    // missed reads.
    const count = Math.max(0, total - readCount);
    res.json({ count });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/b2b/announcements/:id/read ────────────────────────────────────
router.post('/announcements/:id/read', async (req, res) => {
  try {
    const announcement = await prisma.announcement.findUnique({
      where: { id: req.params.id },
      select: { id: true, audience: true },
    });
    if (!announcement || !['b2b', 'all'].includes(announcement.audience)) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    await prisma.announcementRead.upsert({
      where: { userId_announcementId: { userId: req.user.id, announcementId: announcement.id } },
      update: { readAt: new Date() },
      create: { userId: req.user.id, announcementId: announcement.id },
    });

    res.json({ ok: true });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/b2b/account-manager ────────────────────────────────────────────
router.get('/account-manager', async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        accountManagerId: true,
        accountManager: { select: { id: true, name: true, email: true } },
      },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const settings = await prisma.storeSettings.findUnique({
      where: { id: 'default' },
      select: { phone: true, supportEmail: true, companyName: true },
    });

    if (!user.accountManager) {
      return res.json({
        accountManager: null,
        storePhone: settings?.phone || '',
        storeSupportEmail: settings?.supportEmail || settings?.companyName || '',
      });
    }

    res.json({
      accountManager: user.accountManager,
      storePhone: settings?.phone || '',
      storeSupportEmail: settings?.supportEmail || '',
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/b2b/badges ─────────────────────────────────────────────────────
// Single endpoint returning both unread counters so the layout can hit one URL.
router.get('/badges', async (req, res) => {
  const now = new Date();
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { lastNewProductsVisitAt: true, createdAt: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const watermark = user.lastNewProductsVisitAt || user.createdAt;
    const [newProductsCount, totalAnnouncements, readAnnouncements] = await Promise.all([
      prisma.product.count({ where: { status: 'active', createdAt: { gt: watermark } } }),
      prisma.announcement.count({
        where: {
          audience: { in: ['b2b', 'all'] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          publishedAt: { lte: now },
        },
      }),
      prisma.announcementRead.count({ where: { userId: req.user.id } }),
    ]);

    res.json({
      newProducts: newProductsCount,
      announcements: Math.max(0, totalAnnouncements - readAnnouncements),
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
