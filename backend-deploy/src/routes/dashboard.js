import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

const router = express.Router();

// GET /api/dashboard/stats — admin only
router.get('/stats', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const [
      totalProducts,
      activeProducts,
      totalUsers,
      totalCategories,
      totalOrders,
      pendingOrders,
      revenueResult,
      recentProducts,
      recentOrders,
    ] = await Promise.all([
      prisma.product.count(),
      prisma.product.count({ where: { status: 'active' } }),
      prisma.user.count(),
      prisma.category.count(),
      prisma.order.count(),
      prisma.order.count({ where: { status: { in: ['created', 'paid', 'processing'] } } }),
      prisma.order.aggregate({
        _sum: { totalAmount: true },
        where: { status: { in: ['paid', 'captured', 'shipped', 'delivered'] } },
      }),
      prisma.product.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          name: true,
          basePrice: true,
          status: true,
          images: true,
          subcategory: {
            select: {
              name: true,
              category: { select: { name: true } },
            },
          },
        },
      }),
      prisma.order.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          customerName: true,
          customerEmail: true,
          totalAmount: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);

    // Parse images JSON string → array
    const products = recentProducts.map(p => ({
      ...p,
      images: (() => { try { return JSON.parse(p.images || '[]'); } catch { return []; } })(),
    }));

    res.json({
      products: {
        total: totalProducts,
        active: activeProducts,
        draft: totalProducts - activeProducts,
      },
      users: { total: totalUsers },
      categories: { total: totalCategories },
      orders: {
        total: totalOrders,
        pending: pendingOrders,
        revenue: revenueResult._sum.totalAmount || 0,
      },
      recentProducts: products,
      recentOrders,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
