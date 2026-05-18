import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import { ensureAccount, convertPointsToWallet, adjustPoints } from '../services/loyaltyService.js';

const router = express.Router();
router.use(requireAuth);

async function getProgramSettings() {
  const s = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
  return {
    enabled:        s?.loyaltyEnabled ?? false,
    pointsPerRupee: s?.loyaltyPointsPerRupee ?? 1,
    redeemRate:     s?.loyaltyRedeemRate ?? 10,
    minRedeem:      s?.loyaltyMinRedeem ?? 100,
  };
}

// ─── GET /api/loyalty — customer: own account + settings ─────────────────────

router.get('/', async (req, res) => {
  try {
    const [account, settings] = await Promise.all([
      prisma.loyaltyAccount.findUnique({
        where: { userId: req.user.id },
        include: {
          entries: { orderBy: { createdAt: 'desc' }, take: 50 },
        },
      }),
      getProgramSettings(),
    ]);

    if (!account) {
      // auto-provision an empty account on first read
      const created = await prisma.$transaction(async (tx) => ensureAccount(tx, req.user.id));
      return res.json({ balance: created.balance, lifetime: created.lifetime, entries: [], settings });
    }

    res.json({
      balance:  account.balance,
      lifetime: account.lifetime,
      entries:  account.entries,
      settings,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/loyalty/convert — customer: convert points to wallet ─────────

router.post('/convert', async (req, res) => {
  try {
    const { points } = req.body;

    const result = await prisma.$transaction(async (tx) => {
      return convertPointsToWallet(tx, req.user.id, points);
    });

    res.json(result);
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Admin ───────────────────────────────────────────────────────────────────

router.use(requireRole('admin'));

// GET /api/loyalty/admin — paginated list
router.get('/admin', async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = {};
    if (req.query.nonzero === 'true') where.balance = { gt: 0 };

    const [accounts, total] = await Promise.all([
      prisma.loyaltyAccount.findMany({
        where,
        orderBy: { balance: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.loyaltyAccount.count({ where }),
    ]);

    res.json({ accounts, total, page, pages: Math.ceil(total / limit) || 1 });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/loyalty/admin/:userId — full ledger
router.get('/admin/:userId', async (req, res) => {
  try {
    const account = await prisma.loyaltyAccount.findUnique({
      where: { userId: req.params.userId },
      include: {
        user:    { select: { id: true, name: true, email: true } },
        entries: { orderBy: { createdAt: 'desc' }, take: 200 },
      },
    });
    if (!account) {
      const user = await prisma.user.findUnique({
        where: { id: req.params.userId },
        select: { id: true, name: true, email: true },
      });
      if (!user) return res.status(404).json({ error: 'User not found' });
      return res.json({ balance: 0, lifetime: 0, user, entries: [] });
    }
    res.json({
      balance:  account.balance,
      lifetime: account.lifetime,
      user:     account.user,
      entries:  account.entries,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/loyalty/admin/:userId/adjust — body { points: ±N, note }
router.post('/admin/:userId/adjust', async (req, res) => {
  try {
    const { points, note } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { id: true } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const result = await prisma.$transaction(async (tx) => {
      return adjustPoints(tx, user.id, points, note || '', req.user.id);
    });

    res.status(201).json(result);
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
