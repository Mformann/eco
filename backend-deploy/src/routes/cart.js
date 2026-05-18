import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

const GUEST_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const USER_TTL_MS  = 90 * 24 * 60 * 60 * 1000; // 90 days

const WITH_ITEMS = { items: { orderBy: { addedAt: 'asc' } } };

function getUserIdFromReq(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    return payload.id;
  } catch { return null; }
}

async function findSession(req) {
  const userId = getUserIdFromReq(req);
  if (userId) {
    return prisma.cartSession.findFirst({
      where: { userId, expiresAt: { gt: new Date() } },
      include: WITH_ITEMS,
    });
  }
  const guestToken = req.headers['x-cart-session'];
  if (guestToken) {
    return prisma.cartSession.findFirst({
      where: { guestToken, expiresAt: { gt: new Date() } },
      include: WITH_ITEMS,
    });
  }
  return null;
}

async function getOrCreateSession(req) {
  const existing = await findSession(req);
  if (existing) return existing;

  const userId = getUserIdFromReq(req);
  return prisma.cartSession.create({
    data: {
      expiresAt: new Date(Date.now() + (userId ? USER_TTL_MS : GUEST_TTL_MS)),
      ...(userId ? { userId } : { guestToken: randomUUID() }),
    },
    include: WITH_ITEMS,
  });
}

async function refreshSession(sessionId) {
  return prisma.cartSession.findUnique({
    where: { id: sessionId },
    include: WITH_ITEMS,
  });
}

function buildPayload(session) {
  const { items, guestToken } = session;
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = parseFloat(
    items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0).toFixed(2)
  );
  const payload = {
    items: items.map(i => ({
      id: i.id,
      productId: i.productId,
      name: i.productName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      selectedOptions: JSON.parse(i.selectedOptions),
    })),
    itemCount,
    subtotal,
  };
  if (guestToken) payload.cartSessionId = guestToken;
  return payload;
}

// ─── GET /api/cart ───────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const session = await getOrCreateSession(req);
    res.json(buildPayload(session));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/cart/items ────────────────────────────────────────────────────
router.post('/items', async (req, res) => {
  const { productId, name, quantity = 1, selectedOptions = {} } = req.body;
  if (!productId || !name) {
    return res.status(400).json({ error: 'productId and name are required' });
  }

  const qty = Number(quantity);
  if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ error: 'quantity must be a positive integer' });
  }

  try {
    const session = await getOrCreateSession(req);
    const existing = session.items.find(i => i.productId === productId);

    // Fetch product for stock check AND server-side price
    const product = await prisma.product.findUnique({ where: { id: productId }, select: { stock: true, basePrice: true } });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    const existingQty = existing ? existing.quantity : 0;
    const newQty = existingQty + qty;
    if (product.stock < newQty) {
      const available = product.stock - existingQty;
      return res.status(400).json({
        error: product.stock === 0 ? 'Product is out of stock' : 'Not enough stock',
        available: Math.max(0, available),
      });
    }

    // Always use server-side price — never trust client-supplied unitPrice
    const unitPrice = product.basePrice;

    if (existing) {
      await prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: newQty, unitPrice },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          sessionId: session.id,
          productId,
          productName: name,
          quantity: qty,
          unitPrice,
          selectedOptions: JSON.stringify(selectedOptions),
        },
      });
    }

    const updated = await refreshSession(session.id);
    res.json(buildPayload(updated));
  } catch (err) {
    if (err.code === 'P2003') return res.status(404).json({ error: 'Product not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── PATCH /api/cart/items/:id ───────────────────────────────────────────────
router.patch('/items/:id', async (req, res) => {
  const { quantity } = req.body;
  if (quantity == null) return res.status(400).json({ error: 'quantity is required' });

  const qty = Number(quantity);
  if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ error: 'quantity must be a positive integer' });
  }

  try {
    const session = await findSession(req);
    if (!session) return res.status(404).json({ error: 'Cart not found' });

    const item = session.items.find(i => i.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });

    const product = await prisma.product.findUnique({ where: { id: item.productId }, select: { stock: true } });
    if (product && qty > product.stock) {
      return res.status(400).json({ error: 'Not enough stock', available: product.stock });
    }
    await prisma.cartItem.update({ where: { id: item.id }, data: { quantity: qty } });

    const updated = await refreshSession(session.id);
    res.json(buildPayload(updated));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DELETE /api/cart/items/:id ──────────────────────────────────────────────
router.delete('/items/:id', async (req, res) => {
  try {
    const session = await findSession(req);
    if (!session) return res.status(404).json({ error: 'Cart not found' });

    const item = session.items.find(i => i.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });

    await prisma.cartItem.delete({ where: { id: item.id } });

    const updated = await refreshSession(session.id);
    res.json(buildPayload(updated));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/cart/merge — transfer guest cart into authenticated user cart ─
router.post('/merge', async (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: 'Authentication required' });

  const guestToken = req.headers['x-cart-session'];
  if (!guestToken) return res.json({ merged: 0 });

  try {
    const guestSession = await prisma.cartSession.findFirst({
      where: { guestToken, expiresAt: { gt: new Date() } },
      include: WITH_ITEMS,
    });

    if (!guestSession || guestSession.items.length === 0) {
      return res.json({ merged: 0 });
    }

    // Find or create user session
    let userSession = await prisma.cartSession.findFirst({
      where: { userId, expiresAt: { gt: new Date() } },
      include: WITH_ITEMS,
    });

    if (!userSession) {
      userSession = await prisma.cartSession.create({
        data: { userId, expiresAt: new Date(Date.now() + USER_TTL_MS) },
        include: WITH_ITEMS,
      });
    }

    // Merge items: add qty if product already in user cart, otherwise copy
    // P0-5: Validate stock before merging to prevent over-selling
    const skipped = [];
    for (const guestItem of guestSession.items) {
      const product = await prisma.product.findUnique({
        where: { id: guestItem.productId },
        select: { stock: true, name: true, basePrice: true },
      });
      if (!product) {
        skipped.push({ productId: guestItem.productId, reason: 'Product no longer available' });
        continue;
      }

      const existing = userSession.items.find(i => i.productId === guestItem.productId);
      const existingQty = existing ? existing.quantity : 0;
      const desiredQty = existingQty + guestItem.quantity;
      const mergedQty = Math.min(desiredQty, product.stock);

      if (mergedQty <= 0) {
        skipped.push({ productId: guestItem.productId, name: product.name, reason: 'Out of stock' });
        continue;
      }

      if (mergedQty < desiredQty) {
        skipped.push({ productId: guestItem.productId, name: product.name, reason: `Only ${product.stock} in stock` });
      }

      if (existing) {
        await prisma.cartItem.update({
          where: { id: existing.id },
          data: { quantity: mergedQty, unitPrice: product.basePrice },
        });
      } else {
        await prisma.cartItem.create({
          data: {
            sessionId: userSession.id,
            productId: guestItem.productId,
            productName: guestItem.productName,
            quantity: mergedQty,
            unitPrice: product.basePrice,
            selectedOptions: guestItem.selectedOptions,
          },
        });
      }
    }

    await prisma.cartSession.delete({ where: { id: guestSession.id } });

    const updated = await refreshSession(userSession.id);
    res.json({ ...buildPayload(updated), merged: guestSession.items.length - skipped.length, skipped });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── DELETE /api/cart ────────────────────────────────────────────────────────
router.delete('/', async (req, res) => {
  try {
    const session = await findSession(req);
    if (!session) return res.json({ items: [], itemCount: 0, subtotal: 0 });

    await prisma.cartItem.deleteMany({ where: { sessionId: session.id } });

    const updated = await refreshSession(session.id);
    res.json(buildPayload(updated));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
