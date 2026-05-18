import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

const router = express.Router();

const VALID_STATUS = ['pending', 'approved', 'rejected'];

// Filter applied everywhere reviews are shown publicly (product pages + aggregates)
const PUBLIC_REVIEW_FILTER = { status: 'approved', hidden: false };

// GET /api/reviews/products/:productId — public, paginated (approved + not hidden only)
router.get('/products/:productId', async (req, res) => {
  try {
    const { productId } = req.params;
    const page  = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = 6;
    const skip  = (page - 1) * limit;

    const where = { productId, ...PUBLIC_REVIEW_FILTER };

    const [reviews, total, agg] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { name: true } } },
      }),
      prisma.review.count({ where }),
      prisma.review.aggregate({ where, _avg: { rating: true } }),
    ]);

    res.json({
      reviews,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      avgRating: agg._avg.rating ? parseFloat(agg._avg.rating.toFixed(1)) : null,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/reviews — authenticated customer (starts as pending)
router.post('/', requireAuth, async (req, res) => {
  const { productId, rating, title, body } = req.body;
  const userId = req.user.id;

  if (!productId || !rating) {
    return res.status(400).json({ error: 'productId and rating are required' });
  }
  const r = parseInt(rating, 10);
  if (isNaN(r) || r < 1 || r > 5) {
    return res.status(400).json({ error: 'rating must be between 1 and 5' });
  }

  try {
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) return res.status(404).json({ error: 'Product not found' });

    // Check for verified purchase (any paid/completed order containing this product)
    const purchased = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId,
          status: { in: ['paid', 'captured', 'shipped', 'delivered'] },
        },
      },
    });

    const review = await prisma.review.create({
      data: {
        productId,
        userId,
        rating: r,
        title: title?.trim() || '',
        body: body?.trim() || '',
        verified: !!purchased,
        status: 'pending',
      },
      include: { user: { select: { name: true } } },
    });

    res.status(201).json(review);
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'You have already reviewed this product' });
    }
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/reviews — admin: all reviews paginated + optional status/hidden filters
router.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const where = {};
    if (req.query.status && VALID_STATUS.includes(req.query.status)) {
      where.status = req.query.status;
    }
    if (req.query.hidden === 'true')  where.hidden = true;
    if (req.query.hidden === 'false') where.hidden = false;

    const [reviews, total, counts] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          user:    { select: { name: true, email: true } },
          product: { select: { name: true } },
        },
      }),
      prisma.review.count({ where }),
      prisma.review.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    // Normalize counts to always expose all three statuses + hidden
    const byStatus = { pending: 0, approved: 0, rejected: 0 };
    for (const row of counts) {
      if (row.status in byStatus) byStatus[row.status] = row._count._all;
    }
    const hiddenCount = await prisma.review.count({ where: { hidden: true } });

    res.json({
      reviews,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      counts: { ...byStatus, hidden: hiddenCount },
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/reviews/:id — admin: moderate (status/hidden/rejectionReason)
router.patch('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { status, hidden, rejectionReason } = req.body;
    const data = {};

    if (status !== undefined) {
      if (!VALID_STATUS.includes(status)) {
        return res.status(400).json({ error: `status must be one of: ${VALID_STATUS.join(', ')}` });
      }
      data.status = status;
      data.moderatedBy = req.user.id;
      data.moderatedAt = new Date();
    }
    if (hidden !== undefined) {
      data.hidden = !!hidden;
      data.moderatedBy = req.user.id;
      data.moderatedAt = new Date();
    }
    if (rejectionReason !== undefined) {
      data.rejectionReason = String(rejectionReason || '').slice(0, 500);
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    const updated = await prisma.review.update({
      where: { id: req.params.id },
      data,
      include: {
        user:    { select: { name: true, email: true } },
        product: { select: { name: true } },
      },
    });
    res.json(updated);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Review not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/reviews/:id — admin (hard delete retained)
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    await prisma.review.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Review not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
