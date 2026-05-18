import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

const router = express.Router();

function safeUser(user) {
  const {
    password: _pw, resetToken: _rt, resetTokenExpiry: _rte, refreshTokens: _rts,
    emailVerificationToken: _evt, emailVerificationExpiry: _eve, tokenVersion: _tv,
    ...safe
  } = user;
  return safe;
}

// All routes require admin
router.use(requireAuth, requireRole('admin'));

// ─── GET /api/users ──────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const { search, role, status, isB2B } = req.query;
  const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query);

  const where = {};
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { email: { contains: search } },
    ];
  }
  if (role) where.role = role;
  if (status) where.status = status;
  if (isB2B === 'true') where.isB2B = true;
  else if (isB2B === 'false') where.isB2B = false;

  try {
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { name: 'asc' },
        skip,
        take: limitNum,
        include: {
          accountManager: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);
    res.json({ users: users.map(safeUser), total, page: pageNum, limit: limitNum });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /api/users/:id ────────────────────────────────────────────────────
router.patch('/:id', async (req, res) => {
  const { name, email, role, status, isB2B, accountManagerId, b2bEmailsEnabled } = req.body;

  const hasAnyField = [name, email, role, status, isB2B, accountManagerId, b2bEmailsEnabled]
    .some((v) => v !== undefined);
  if (!hasAnyField) {
    return res.status(400).json({ error: 'At least one field is required' });
  }

  // Prevent admin from demoting themselves
  if (role && req.params.id === req.user.id) {
    return res.status(400).json({ error: 'Cannot change your own role' });
  }

  if (role !== undefined && !['admin', 'editor', 'customer'].includes(role)) {
    return res.status(400).json({ error: 'role must be "admin", "editor", or "customer"' });
  }
  if (status !== undefined && !['active', 'inactive'].includes(status)) {
    return res.status(400).json({ error: 'status must be "active" or "inactive"' });
  }
  if (isB2B !== undefined && typeof isB2B !== 'boolean') {
    return res.status(400).json({ error: 'isB2B must be a boolean' });
  }
  if (b2bEmailsEnabled !== undefined && typeof b2bEmailsEnabled !== 'boolean') {
    return res.status(400).json({ error: 'b2bEmailsEnabled must be a boolean' });
  }
  if (accountManagerId !== undefined && accountManagerId !== null && typeof accountManagerId !== 'string') {
    return res.status(400).json({ error: 'accountManagerId must be a string or null' });
  }

  try {
    // Email uniqueness check
    if (email) {
      const existing = await prisma.user.findFirst({ where: { email: email.toLowerCase() } });
      if (existing && existing.id !== req.params.id) {
        return res.status(409).json({ error: 'Email is already in use' });
      }
    }

    // Account manager must be an existing admin
    if (accountManagerId) {
      const manager = await prisma.user.findUnique({
        where: { id: accountManagerId },
        select: { id: true, role: true },
      });
      if (!manager) {
        return res.status(400).json({ error: 'Account manager not found' });
      }
      if (manager.role !== 'admin') {
        return res.status(400).json({ error: 'Account manager must have role "admin"' });
      }
    }

    // If toggling isB2B, bump tokenVersion so the new JWT claim propagates
    const current = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { isB2B: true },
    });
    if (!current) return res.status(404).json({ error: 'User not found' });
    const b2bChanging = isB2B !== undefined && !!isB2B !== !!current.isB2B;

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        ...(name !== undefined && { name }),
        ...(email !== undefined && { email: email.toLowerCase(), emailVerified: false }),
        ...(role !== undefined && { role }),
        ...(status !== undefined && { status }),
        ...(isB2B !== undefined && { isB2B: !!isB2B }),
        ...(b2bEmailsEnabled !== undefined && { b2bEmailsEnabled: !!b2bEmailsEnabled }),
        ...(accountManagerId !== undefined && { accountManagerId: accountManagerId || null }),
        ...(b2bChanging && { tokenVersion: { increment: 1 } }),
      },
      include: {
        accountManager: { select: { id: true, name: true, email: true } },
      },
    });

    res.json(safeUser(updated));
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'User not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DELETE /api/users/:id ───────────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'Cannot delete yourself' });
  }

  try {
    await prisma.user.delete({ where: { id: req.params.id } });
    res.json({ message: 'User deleted' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'User not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
