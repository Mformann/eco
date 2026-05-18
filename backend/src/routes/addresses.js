import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import requireAuth from '../middleware/requireAuth.js';
import { validateGstin } from '../lib/gstin.js';

const router = express.Router();

router.use(requireAuth);

// ─── GET /api/addresses ─────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    res.json(addresses);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/addresses ────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const { label, line1, line2, city, state, pincode, country, isDefault, companyName, gstin } = req.body;

  if (!line1 || !city || !state || !pincode) {
    return res.status(400).json({ error: 'line1, city, state, and pincode are required' });
  }

  try {
    const safeGstin = validateGstin(gstin);

    // If setting as default, unset other defaults first
    if (isDefault) {
      await prisma.address.updateMany({
        where: { userId: req.user.id, isDefault: true },
        data: { isDefault: false },
      });
    }

    const address = await prisma.address.create({
      data: {
        userId: req.user.id,
        label: label || 'Home',
        line1,
        line2: line2 || '',
        city,
        state,
        pincode,
        country: country || 'IN',
        isDefault: isDefault || false,
        companyName: companyName || '',
        gstin: safeGstin,
      },
    });

    res.status(201).json(address);
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /api/addresses/:id ───────────────────────────────────────────────
router.patch('/:id', async (req, res) => {
  const { label, line1, line2, city, state, pincode, country, isDefault, companyName, gstin } = req.body;

  try {
    const address = await prisma.address.findUnique({ where: { id: req.params.id } });
    if (!address) return res.status(404).json({ error: 'Address not found' });
    if (address.userId !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    let safeGstin;
    if (gstin !== undefined) safeGstin = validateGstin(gstin);

    // If setting as default, unset other defaults first
    if (isDefault && !address.isDefault) {
      await prisma.address.updateMany({
        where: { userId: req.user.id, isDefault: true },
        data: { isDefault: false },
      });
    }

    const updated = await prisma.address.update({
      where: { id: req.params.id },
      data: {
        ...(label !== undefined && { label }),
        ...(line1 !== undefined && { line1 }),
        ...(line2 !== undefined && { line2 }),
        ...(city !== undefined && { city }),
        ...(state !== undefined && { state }),
        ...(pincode !== undefined && { pincode }),
        ...(country !== undefined && { country }),
        ...(isDefault !== undefined && { isDefault }),
        ...(companyName !== undefined && { companyName }),
        ...(gstin !== undefined && { gstin: safeGstin }),
      },
    });

    res.json(updated);
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DELETE /api/addresses/:id ──────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const address = await prisma.address.findUnique({ where: { id: req.params.id } });
    if (!address) return res.status(404).json({ error: 'Address not found' });
    if (address.userId !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    await prisma.address.delete({ where: { id: req.params.id } });

    // If deleted was default, promote another one
    if (address.isDefault) {
      const next = await prisma.address.findFirst({
        where: { userId: req.user.id },
        orderBy: { createdAt: 'desc' },
      });
      if (next) {
        await prisma.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    }

    res.json({ message: 'Address deleted' });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
