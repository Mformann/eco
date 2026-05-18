import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import requireAuth from '../middleware/requireAuth.js';

const router = express.Router();

router.use(requireAuth);

// ─── GET /api/wishlist — user's wishlist with product details ───────────────
router.get('/', async (req, res) => {
  try {
    const items = await prisma.wishlistItem.findMany({
      where: { userId: req.user.id },
      include: { product: true },
      orderBy: { addedAt: 'desc' },
    });

    const products = items.map(item => ({
      ...item.product,
      images: JSON.parse(item.product.images),
      features: JSON.parse(item.product.features),
      wishlistItemId: item.id,
      addedAt: item.addedAt,
    }));

    res.json(products);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/wishlist/ids — just product IDs (for heart icon state) ────────
router.get('/ids', async (req, res) => {
  try {
    const items = await prisma.wishlistItem.findMany({
      where: { userId: req.user.id },
      select: { productId: true },
    });
    res.json(items.map(i => i.productId));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/wishlist — add product to wishlist ───────────────────────────
router.post('/', async (req, res) => {
  const { productId } = req.body;
  if (!productId) return res.status(400).json({ error: 'productId is required' });

  try {
    const item = await prisma.wishlistItem.create({
      data: { userId: req.user.id, productId },
    });
    res.status(201).json(item);
  } catch (err) {
    // Unique constraint = already in wishlist
    if (err.code === 'P2002') return res.status(409).json({ error: 'Already in wishlist' });
    if (err.code === 'P2003') return res.status(404).json({ error: 'Product not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DELETE /api/wishlist/:productId — remove from wishlist ─────────────────
router.delete('/:productId', async (req, res) => {
  try {
    await prisma.wishlistItem.deleteMany({
      where: { userId: req.user.id, productId: req.params.productId },
    });
    res.json({ message: 'Removed from wishlist' });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
