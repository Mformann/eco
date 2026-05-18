import express from 'express';
import crypto from 'crypto';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

const router = express.Router();

const parseFeature = (f) => ({
  ...f,
  options: JSON.parse(f.options),
});

router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.subcategoryId) where.subcategoryId = req.query.subcategoryId;

    const features = await prisma.feature.findMany({
      where,
      include: { subcategory: { select: { id: true, name: true, categoryId: true } } },
    });
    res.json(features.map(parseFeature));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const feature = await prisma.feature.findUnique({
      where: { id: req.params.id },
      include: { subcategory: { select: { id: true, name: true, categoryId: true } } },
    });
    if (!feature) return res.status(404).json({ error: 'Not found' });
    res.json(parseFeature(feature));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { name, type, affectsPrice, options, imageUrl, subcategoryId } = req.body;
    const id = `feat-${crypto.randomUUID()}`;
    const feature = await prisma.feature.create({
      data: {
        id, name, type,
        affectsPrice: affectsPrice ?? true,
        options: JSON.stringify(options || []),
        imageUrl: imageUrl || '',
        subcategoryId: subcategoryId || null,
      },
      include: { subcategory: { select: { id: true, name: true, categoryId: true } } },
    });
    res.status(201).json(parseFeature(feature));
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Already exists' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { name, type, affectsPrice, options, imageUrl, subcategoryId } = req.body;
    const data = { name, type, affectsPrice, options: JSON.stringify(options), imageUrl: imageUrl ?? '' };
    if (subcategoryId !== undefined) data.subcategoryId = subcategoryId || null;

    const feature = await prisma.feature.update({
      where: { id: req.params.id },
      data,
      include: { subcategory: { select: { id: true, name: true, categoryId: true } } },
    });
    res.json(parseFeature(feature));
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Not found' });
    if (err.code === 'P2002') return res.status(409).json({ error: 'Already exists' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    await prisma.feature.delete({ where: { id: req.params.id } });
    res.json({ message: 'Deleted' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
