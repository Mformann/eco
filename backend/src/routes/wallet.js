import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import { ensureWallet, adjustWallet } from '../services/walletService.js';

const router = express.Router();
router.use(requireAuth);

// ─── GET /api/wallet — customer: own balance + ledger ───────────────────────

router.get('/', async (req, res) => {
  try {
    const wallet = await prisma.wallet.findUnique({
      where: { userId: req.user.id },
      include: {
        entries: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });

    // Auto-provision empty wallet for new users
    if (!wallet) {
      const created = await prisma.$transaction(async (tx) => ensureWallet(tx, req.user.id));
      return res.json({ balance: created.balance, currency: created.currency, entries: [] });
    }

    res.json({
      balance: wallet.balance,
      currency: wallet.currency,
      entries: wallet.entries,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Admin ─────────────────────────────────────────────────────────────────

router.use(requireRole('admin'));

// GET /api/wallet/admin — paginated list of all wallets
router.get('/admin', async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const where = {};
    if (req.query.nonzero === 'true') where.balance = { gt: 0 };

    const [wallets, total] = await Promise.all([
      prisma.wallet.findMany({
        where,
        orderBy: { balance: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.wallet.count({ where }),
    ]);

    res.json({ wallets, total, page, pages: Math.ceil(total / limit) || 1 });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/wallet/admin/:userId — specific user's wallet + full ledger
router.get('/admin/:userId', async (req, res) => {
  try {
    const wallet = await prisma.wallet.findUnique({
      where: { userId: req.params.userId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        entries: { orderBy: { createdAt: 'desc' }, take: 200 },
      },
    });
    if (!wallet) {
      const user = await prisma.user.findUnique({
        where: { id: req.params.userId },
        select: { id: true, name: true, email: true },
      });
      if (!user) return res.status(404).json({ error: 'User not found' });
      return res.json({ balance: 0, currency: 'INR', user, entries: [] });
    }
    res.json({
      balance: wallet.balance,
      currency: wallet.currency,
      user: wallet.user,
      entries: wallet.entries,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/wallet/admin/:userId/adjust — manual credit/debit
// body: { amount: +5 | -5, note }
router.post('/admin/:userId/adjust', async (req, res) => {
  try {
    const { amount, note } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { id: true } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const result = await prisma.$transaction(async (tx) => {
      return adjustWallet(tx, user.id, amount, note || '', req.user.id);
    });

    res.status(201).json(result);
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
