import express from 'express';
import prisma from '../../lib/prisma.js';
import logger from '../../lib/logger.js';
import { parsePagination } from '../../lib/pagination.js';
import requireAuth from '../../middleware/requireAuth.js';
import requireRole from '../../middleware/requireRole.js';
import { sendEnquiryResponseEmail, sendAnnouncementEmail } from '../../lib/emailService.js';

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

function safeParse(str, fallback = []) {
  try { return JSON.parse(str); } catch { return fallback; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── ENQUIRIES ───────────────────────────────────────────────────────────────

// GET /api/admin/b2b/enquiries
router.get('/enquiries', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const where = {};
  if (req.query.type && ['quote', 'bulk'].includes(req.query.type)) where.type = req.query.type;
  if (req.query.status && ['pending', 'responded', 'closed'].includes(req.query.status)) where.status = req.query.status;
  if (req.query.userId) where.userId = req.query.userId;
  if (req.query.search) {
    where.OR = [
      { subject: { contains: req.query.search } },
      { message: { contains: req.query.search } },
    ];
  }

  try {
    const [total, rows] = await Promise.all([
      prisma.enquiry.count({ where }),
      prisma.enquiry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
    ]);
    const enquiries = rows.map((e) => ({ ...e, items: safeParse(e.items, []) }));
    res.json({ enquiries, total, page, limit });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/admin/b2b/enquiries/:id
router.get('/enquiries/:id', async (req, res) => {
  try {
    const enquiry = await prisma.enquiry.findUnique({
      where: { id: req.params.id },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });
    res.json({ ...enquiry, items: safeParse(enquiry.items, []) });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/admin/b2b/enquiries/:id — respond or change status
router.patch('/enquiries/:id', async (req, res) => {
  const { adminResponse, status } = req.body;

  if (adminResponse === undefined && status === undefined) {
    return res.status(400).json({ error: 'At least one of adminResponse or status is required' });
  }
  if (adminResponse !== undefined && typeof adminResponse !== 'string') {
    return res.status(400).json({ error: 'adminResponse must be a string' });
  }
  if (adminResponse && adminResponse.length > 10000) {
    return res.status(400).json({ error: 'adminResponse must not exceed 10000 characters' });
  }
  if (status !== undefined && !['pending', 'responded', 'closed'].includes(status)) {
    return res.status(400).json({ error: 'status must be "pending", "responded", or "closed"' });
  }

  try {
    const existing = await prisma.enquiry.findUnique({
      where: { id: req.params.id },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Enquiry not found' });

    // If an adminResponse is provided, auto-flip to "responded" unless the caller
    // explicitly passed a different status (e.g. reopening).
    const nextStatus = status !== undefined
      ? status
      : (adminResponse ? 'responded' : existing.status);

    const updated = await prisma.enquiry.update({
      where: { id: req.params.id },
      data: {
        ...(adminResponse !== undefined && {
          adminResponse,
          respondedBy: req.user.id,
          respondedAt: new Date(),
        }),
        status: nextStatus,
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    // Fire-and-forget email when a new admin response was supplied
    if (adminResponse && adminResponse.trim() !== '' && existing.user?.email) {
      sendEnquiryResponseEmail({
        to: existing.user.email,
        name: existing.user.name,
        enquiry: updated,
      }).catch((err) => logger.error({ err }, '[B2B] Failed to send enquiry response email'));
    }

    res.json({ ...updated, items: safeParse(updated.items, []) });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Enquiry not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── ANNOUNCEMENTS ───────────────────────────────────────────────────────────

// GET /api/admin/b2b/announcements
router.get('/announcements', async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  try {
    const [total, rows] = await Promise.all([
      prisma.announcement.count(),
      prisma.announcement.findMany({
        orderBy: { publishedAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);
    res.json({ announcements: rows, total, page, limit });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/admin/b2b/announcements
router.post('/announcements', async (req, res) => {
  const { title, body, audience, sendEmail, expiresAt, publishedAt } = req.body;

  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }
  if (title.length > 200) {
    return res.status(400).json({ error: 'title must not exceed 200 characters' });
  }
  if (!body || typeof body !== 'string' || !body.trim()) {
    return res.status(400).json({ error: 'body is required' });
  }
  if (body.length > 20000) {
    return res.status(400).json({ error: 'body must not exceed 20000 characters' });
  }
  if (audience !== undefined && !['b2b', 'all'].includes(audience)) {
    return res.status(400).json({ error: 'audience must be "b2b" or "all"' });
  }

  let expires = null;
  if (expiresAt) {
    const d = new Date(expiresAt);
    if (Number.isNaN(d.getTime())) {
      return res.status(400).json({ error: 'expiresAt is invalid' });
    }
    expires = d;
  }
  let published = new Date();
  if (publishedAt) {
    const d = new Date(publishedAt);
    if (Number.isNaN(d.getTime())) {
      return res.status(400).json({ error: 'publishedAt is invalid' });
    }
    published = d;
  }

  try {
    const created = await prisma.announcement.create({
      data: {
        title: title.trim(),
        body: body.toString(),
        audience: audience || 'b2b',
        sendEmail: !!sendEmail,
        publishedAt: published,
        expiresAt: expires,
        createdBy: req.user.id,
      },
    });

    // Fire-and-forget email fan-out when requested
    if (created.sendEmail) {
      (async () => {
        try {
          const targetAudience = created.audience === 'all' ? {} : { isB2B: true };
          const recipients = await prisma.user.findMany({
            where: {
              ...targetAudience,
              status: 'active',
              emailVerified: true,
              b2bEmailsEnabled: true,
            },
            select: { id: true, name: true, email: true },
          });

          for (const r of recipients) {
            try {
              await sendAnnouncementEmail({ to: r.email, name: r.name, announcement: created });
              await sleep(1000);
            } catch (mailErr) {
              logger.error({ err: mailErr, userId: r.id }, '[B2B] Announcement email failed');
            }
          }
          logger.info({ announcementId: created.id, count: recipients.length }, '[B2B] Announcement email fan-out done');
        } catch (fanErr) {
          logger.error({ err: fanErr }, '[B2B] Announcement fan-out failed');
        }
      })();
    }

    res.status(201).json(created);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/admin/b2b/announcements/:id
router.put('/announcements/:id', async (req, res) => {
  const { title, body, audience, expiresAt, publishedAt } = req.body;

  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return res.status(400).json({ error: 'title must be a non-empty string' });
  }
  if (title && title.length > 200) {
    return res.status(400).json({ error: 'title must not exceed 200 characters' });
  }
  if (body !== undefined && (typeof body !== 'string' || !body.trim())) {
    return res.status(400).json({ error: 'body must be a non-empty string' });
  }
  if (body && body.length > 20000) {
    return res.status(400).json({ error: 'body must not exceed 20000 characters' });
  }
  if (audience !== undefined && !['b2b', 'all'].includes(audience)) {
    return res.status(400).json({ error: 'audience must be "b2b" or "all"' });
  }

  const data = {};
  if (title !== undefined) data.title = title.trim();
  if (body !== undefined) data.body = body;
  if (audience !== undefined) data.audience = audience;
  if (expiresAt !== undefined) {
    if (expiresAt === null) data.expiresAt = null;
    else {
      const d = new Date(expiresAt);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'expiresAt is invalid' });
      data.expiresAt = d;
    }
  }
  if (publishedAt !== undefined) {
    const d = new Date(publishedAt);
    if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'publishedAt is invalid' });
    data.publishedAt = d;
  }

  try {
    const updated = await prisma.announcement.update({
      where: { id: req.params.id },
      data,
    });
    res.json(updated);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Announcement not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/admin/b2b/announcements/:id
router.delete('/announcements/:id', async (req, res) => {
  try {
    await prisma.announcement.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Announcement not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
