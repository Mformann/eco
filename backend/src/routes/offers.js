import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

const router = express.Router();

// ─── GET /api/offers/active — Public: active offers only ────────────────────
router.get('/active', async (_req, res) => {
  try {
    const now = new Date();
    const offers = await prisma.offer.findMany({
      where: {
        active: true,
        OR: [
          { startDate: null, endDate: null },
          { startDate: null, endDate: { gte: now } },
          { endDate: null, startDate: { lte: now } },
          { startDate: { lte: now }, endDate: { gte: now } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(offers);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Admin routes ───────────────────────────────────────────────────────────
router.use(requireAuth, requireRole('admin'));

// GET /api/offers — all offers (paginated)
router.get('/', async (req, res) => {
  const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query);

  try {
    const [offers, total] = await Promise.all([
      prisma.offer.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.offer.count(),
    ]);
    res.json({ offers, total, page: pageNum, limit: limitNum });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/offers
router.post('/', async (req, res) => {
  const { name, type, value, scope, targetIds, active, startDate, endDate } = req.body;

  if (!name || !type || value == null || !scope) {
    return res.status(400).json({ error: 'name, type, value, and scope are required' });
  }
  if (!['percentage', 'flat'].includes(type)) {
    return res.status(400).json({ error: 'type must be "percentage" or "flat"' });
  }
  if (!['product', 'category', 'site'].includes(scope)) {
    return res.status(400).json({ error: 'scope must be "product", "category", or "site"' });
  }
  if (isNaN(Number(value))) {
    return res.status(400).json({ error: 'Invalid offer value' });
  }
  if (Number(value) < 0) {
    return res.status(400).json({ error: 'value must not be negative' });
  }
  if (type === 'percentage' && (Number(value) < 0 || Number(value) > 100)) {
    return res.status(400).json({ error: 'Percentage value must be between 0 and 100' });
  }
  if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
    return res.status(400).json({ error: 'endDate must not precede startDate' });
  }

  try {
    const offer = await prisma.offer.create({
      data: {
        name,
        type,
        value: Number(value),
        scope,
        targetIds: JSON.stringify(targetIds || []),
        active: active !== false,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
      },
    });
    res.status(201).json(offer);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/offers/:id
router.put('/:id', async (req, res) => {
  const { name, type, value, scope, targetIds, active, startDate, endDate } = req.body;

  if (type !== undefined && !['percentage', 'flat'].includes(type)) {
    return res.status(400).json({ error: 'type must be "percentage" or "flat"' });
  }
  if (scope !== undefined && !['product', 'category', 'site'].includes(scope)) {
    return res.status(400).json({ error: 'scope must be "product", "category", or "site"' });
  }
  if (value !== undefined && isNaN(Number(value))) {
    return res.status(400).json({ error: 'Invalid offer value' });
  }
  if (value !== undefined && Number(value) < 0) {
    return res.status(400).json({ error: 'value must not be negative' });
  }
  if (startDate !== undefined && endDate !== undefined && startDate && endDate && new Date(endDate) < new Date(startDate)) {
    return res.status(400).json({ error: 'endDate must not precede startDate' });
  }
  // Determine effective type: use provided type, or fetch existing offer's type for validation
  const effectiveType = type;
  if (effectiveType === 'percentage' && value !== undefined && (Number(value) < 0 || Number(value) > 100)) {
    return res.status(400).json({ error: 'Percentage value must be between 0 and 100' });
  }

  try {
    // If type is not being changed but value is, check existing offer's type
    if (!effectiveType && value !== undefined) {
      const existing = await prisma.offer.findUnique({ where: { id: req.params.id } });
      if (existing && existing.type === 'percentage' && (Number(value) < 0 || Number(value) > 100)) {
        return res.status(400).json({ error: 'Percentage value must be between 0 and 100' });
      }
    }

    const offer = await prisma.offer.update({
      where: { id: req.params.id },
      data: {
        ...(name !== undefined && { name }),
        ...(type !== undefined && { type }),
        ...(value !== undefined && { value: Number(value) }),
        ...(scope !== undefined && { scope }),
        ...(targetIds !== undefined && { targetIds: JSON.stringify(targetIds) }),
        ...(active !== undefined && { active }),
        ...(startDate !== undefined && { startDate: startDate ? new Date(startDate) : null }),
        ...(endDate !== undefined && { endDate: endDate ? new Date(endDate) : null }),
      },
    });
    res.json(offer);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Offer not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/offers/:id
router.delete('/:id', async (req, res) => {
  try {
    await prisma.offer.delete({ where: { id: req.params.id } });
    res.json({ message: 'Offer deleted' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Offer not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
