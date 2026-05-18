import crypto from 'node:crypto';
import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import { parsePagination } from '../lib/pagination.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import { validateGstRate, validateHsn } from '../lib/gst.js';

const router = express.Router();

function safeParse(str, fallback = []) {
  try { return JSON.parse(str); } catch { return fallback; }
}

const parseProduct = (p) => {
  const stock = p.stock ?? 0;
  const lowStockThreshold = p.lowStockThreshold ?? 5;
  let availability;
  if (stock === 0) availability = 'out_of_stock';
  else if (stock <= lowStockThreshold) availability = 'low_stock';
  else availability = 'in_stock';
  return {
    ...p,
    images: safeParse(p.images, []),
    features: safeParse(p.features, []),
    stock,
    lowStockThreshold,
    availability,
  };
};

// Attach avgRating + reviewCount to each product
async function enrichWithRatings(products) {
  if (products.length === 0) return products;
  const ids = products.map(p => p.id);
  const aggs = await prisma.review.groupBy({
    by: ['productId'],
    _avg: { rating: true },
    _count: { id: true },
    where: { productId: { in: ids }, status: 'approved', hidden: false },
  });
  const map = {};
  for (const a of aggs) {
    map[a.productId] = {
      avgRating: a._avg.rating ? parseFloat(a._avg.rating.toFixed(1)) : null,
      reviewCount: a._count.id,
    };
  }
  return products.map(p => ({
    ...p,
    avgRating:   map[p.id]?.avgRating ?? null,
    reviewCount: map[p.id]?.reviewCount ?? 0,
  }));
}

// Fetch active offers and enrich products with best applicable discount
async function enrichWithOffers(products) {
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
  });

  if (offers.length === 0) return products;

  return products.map(product => {
    let bestOffer = null;
    let bestSaving = 0;

    for (const offer of offers) {
      let applies = false;
      if (offer.scope === 'site') applies = true;
      else if (offer.scope === 'product') {
        const ids = safeParse(offer.targetIds, []);
        applies = ids.includes(product.id);
      } else if (offer.scope === 'category') {
        const ids = safeParse(offer.targetIds, []);
        applies = ids.includes(product.subcategoryId);
        // Also check parent category if subcategory has it
        if (!applies && product.subcategory?.categoryId) {
          applies = ids.includes(product.subcategory.categoryId);
        }
      }

      if (!applies) continue;

      const saving = offer.type === 'percentage'
        ? product.basePrice * (offer.value / 100)
        : offer.value;

      if (saving > bestSaving) {
        bestSaving = saving;
        bestOffer = offer;
      }
    }

    if (!bestOffer) return product;

    const discountedPrice = parseFloat(Math.max(0, product.basePrice - bestSaving).toFixed(2));
    return {
      ...product,
      discount: { type: bestOffer.type, value: bestOffer.value, name: bestOffer.name },
      discountedPrice,
    };
  });
}

router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.subcategoryId) where.subcategoryId = req.query.subcategoryId;
    if (req.query.status) where.status = req.query.status;
    if (req.query.featured === 'true') where.featured = true;
    if (req.query.search) where.name = { contains: req.query.search };
    if (req.query.categoryId) where.subcategory = { categoryId: req.query.categoryId };

    const sortMap = {
      price_asc:  { basePrice: 'asc' },
      price_desc: { basePrice: 'desc' },
      name_asc:   { name: 'asc' },
      name_desc:  { name: 'desc' },
    };
    const orderBy = sortMap[req.query.sort] ?? undefined;

    const { page, limit, skip } = parsePagination(req.query);

    const [total, rows] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({ where, orderBy, skip, take: limit, include: { subcategory: { select: { categoryId: true } } } }),
    ]);

    const enriched = await enrichWithRatings(await enrichWithOffers(rows.map(parseProduct)));
    res.json({
      products: enriched,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /slug/:slug — Lookup product by slug (falls back to ID for products without slugs)
router.get('/slug/:slug', async (req, res) => {
  try {
    // Try slug first
    let match = await prisma.product.findUnique({ where: { slug: req.params.slug }, select: { id: true } });
    // Fallback to ID lookup (products created before slug support have null slugs)
    if (!match) match = await prisma.product.findUnique({ where: { id: req.params.slug }, select: { id: true } });
    if (!match) return res.status(404).json({ error: 'Product not found' });
    req.params.id = match.id;
    return productDetailHandler(req, res);
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', productDetailHandler);

async function productDetailHandler(req, res) {
  try {
    const includes = req.query.include ? req.query.include.split(',') : [];
    const wantsSubcategory = includes.includes('subcategory') || includes.includes('category');
    const wantsCategory    = includes.includes('category');
    const wantsFeatures    = includes.includes('features');
    const wantsRelated     = includes.includes('related');

    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      ...(wantsSubcategory && {
        include: {
          subcategory: {
            select: {
              id: true, name: true, slug: true, categoryId: true, image: true,
              ...(wantsCategory && {
                category: { select: { id: true, name: true, slug: true, image: true } },
              }),
            },
          },
        },
      }),
    });

    if (!product) return res.status(404).json({ error: 'Not found' });

    const result = parseProduct(product);

    result.bulkPricingTiers = await prisma.bulkPricingTier.findMany({
      where: { productId: result.id },
      orderBy: { minQuantity: 'asc' },
    });

    if (wantsFeatures) {
      const productFeatures = await prisma.productFeature.findMany({
        where: { productId: result.id },
        include: { feature: true },
        orderBy: { order: 'asc' },
      });

      if (productFeatures.length > 0) {
        result.featureDetails = productFeatures.map(pf => {
          const customOptions = safeParse(pf.options, []);
          const featureOptions = safeParse(pf.feature.options, []);
          return {
            ...pf.feature,
            options: customOptions.length > 0 ? customOptions : featureOptions,
            isCustomized: customOptions.length > 0,
            required: pf.required,
            order: pf.order,
          };
        });
      } else if (result.features.length > 0) {
        // Fallback to legacy JSON array for products not yet migrated
        const featureRows = await prisma.feature.findMany({
          where: { id: { in: result.features } },
        });
        result.featureDetails = featureRows.map(f => ({
          ...f,
          options: safeParse(f.options, []),
          isCustomized: false,
        }));
      } else {
        result.featureDetails = [];
      }
    }

    if (wantsRelated) {
      const related = await prisma.product.findMany({
        where: { subcategoryId: result.subcategoryId, id: { not: result.id } },
        take: 4,
      });
      result.related = await enrichWithRatings(await enrichWithOffers(related.map(parseProduct)));
    }

    const [withOffers] = await enrichWithOffers([result]);
    const [enriched] = await enrichWithRatings([withOffers]);
    res.json(enriched);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
}

router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  const {
    name, subcategoryId, images, basePrice, unit, features, status, featured,
    seoTitle, metaDescription, slug, keywords, description, sku,
    productFeatureOverrides, stock, lowStockThreshold, gstRate, hsnCode,
    weightGrams, bulkPricing,
    metaPixelIdOverride, gaMeasurementIdOverride, tiktokPixelIdOverride,
    customPixelJson,
  } = req.body;

  if (!name || !subcategoryId || basePrice === undefined || basePrice === null || !unit) {
    return res.status(400).json({ error: 'name, subcategoryId, basePrice, and unit are required' });
  }

  if (isNaN(Number(basePrice)) || Number(basePrice) < 0) {
    return res.status(400).json({ error: 'basePrice must be a non-negative number' });
  }

  // Validate GST rate + HSN code when provided (both optional; defaults handle nil)
  let safeGstRate = 18;
  let safeHsn = '';
  try {
    if (gstRate !== undefined && gstRate !== null && gstRate !== '') {
      safeGstRate = validateGstRate(gstRate);
    }
    safeHsn = validateHsn(hsnCode);
  } catch (e) {
    if (e.statusCode === 400) return res.status(400).json({ error: e.message });
    throw e;
  }

  // Validate customPixelJson is valid JSON if provided
  if (customPixelJson != null && String(customPixelJson).trim() !== '') {
    try { JSON.parse(String(customPixelJson)); }
    catch { return res.status(400).json({ error: 'customPixelJson must be valid JSON' }); }
  }

  try {
    const id = `prod-${crypto.randomUUID()}`;
    const featureIds = features || [];

    const product = await prisma.$transaction(async (tx) => {
      const prod = await tx.product.create({
        data: {
          id, name, subcategoryId,
          images: JSON.stringify(images || []),
          basePrice, unit,
          features: JSON.stringify(featureIds),
          status: status || 'active',
          featured: featured || false,
          seoTitle: seoTitle || '',
          metaDescription: metaDescription || '',
          slug: slug || null,
          keywords: keywords || '',
          description: description || '',
          sku: sku || null,
          stock: typeof stock === 'number' ? Math.max(0, Math.floor(stock)) : 0,
          lowStockThreshold: typeof lowStockThreshold === 'number' ? Math.max(0, Math.floor(lowStockThreshold)) : 5,
          gstRate: safeGstRate,
          hsnCode: safeHsn,
          weightGrams: typeof weightGrams === 'number' ? Math.max(1, Math.floor(weightGrams)) : 500,
          metaPixelIdOverride: metaPixelIdOverride || '',
          gaMeasurementIdOverride: gaMeasurementIdOverride || '',
          tiktokPixelIdOverride: tiktokPixelIdOverride || '',
          customPixelJson: customPixelJson || '{}',
        },
      });

      if (featureIds.length > 0) {
        const overrides = productFeatureOverrides || {};
        await tx.productFeature.createMany({
          data: featureIds.map((fId, idx) => ({
            productId: id,
            featureId: fId,
            order: idx,
            required: false,
            options: JSON.stringify(overrides[fId]?.options || []),
          })),
        });
      }

      // Persist bulk pricing tiers
      if (Array.isArray(bulkPricing) && bulkPricing.length > 0) {
        await tx.bulkPricingTier.createMany({
          data: bulkPricing.map(t => ({
            productId: id,
            minQuantity: Math.max(1, Math.floor(Number(t.minQuantity))),
            pricePerUnit: Math.max(0, Number(t.pricePerUnit)),
            label: t.label || '',
          })),
        });
      }

      await tx.subcategory.update({
        where: { id: subcategoryId },
        data: { productCount: { increment: 1 } },
      });

      return prod;
    });

    res.status(201).json(parseProduct(product));
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Already exists' });
    if (err.code === 'P2003') return res.status(400).json({ error: 'Invalid reference (subcategory or unit not found)' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const {
      name, subcategoryId, images, basePrice, unit, features, status, featured,
      seoTitle, metaDescription, slug, keywords, description, sku,
      productFeatureOverrides, stock, lowStockThreshold, gstRate, hsnCode,
      weightGrams, bulkPricing,
      metaPixelIdOverride, gaMeasurementIdOverride, tiktokPixelIdOverride,
      customPixelJson,
    } = req.body;
    const featureIds = features || [];
    const productId = req.params.id;

    // Validate GST rate + HSN (partial update — only validate if provided)
    let safeGstRate;
    let safeHsn;
    try {
      if (gstRate !== undefined && gstRate !== null && gstRate !== '') {
        safeGstRate = validateGstRate(gstRate);
      }
      if (hsnCode !== undefined) {
        safeHsn = validateHsn(hsnCode);
      }
    } catch (e) {
      if (e.statusCode === 400) return res.status(400).json({ error: e.message });
      throw e;
    }

    if (customPixelJson !== undefined && String(customPixelJson).trim() !== '') {
      try { JSON.parse(String(customPixelJson)); }
      catch { return res.status(400).json({ error: 'customPixelJson must be valid JSON' }); }
    }

    const product = await prisma.$transaction(async (tx) => {
      const existing = await tx.product.findUnique({ where: { id: productId }, select: { subcategoryId: true } });
      if (!existing) throw Object.assign(new Error('Not found'), { code: 'P2025' });

      const prod = await tx.product.update({
        where: { id: productId },
        data: {
          name, subcategoryId,
          images: JSON.stringify(images || []),
          basePrice, unit,
          features: JSON.stringify(featureIds),
          status, featured, seoTitle, description,
          ...(metaDescription !== undefined && { metaDescription }),
          ...(slug !== undefined && { slug: slug || null }),
          ...(keywords !== undefined && { keywords }),
          sku: sku || null,
          ...(stock !== undefined && { stock: Math.max(0, Math.floor(Number(stock))) }),
          ...(lowStockThreshold !== undefined && { lowStockThreshold: Math.max(0, Math.floor(Number(lowStockThreshold))) }),
          ...(safeGstRate !== undefined && { gstRate: safeGstRate }),
          ...(safeHsn !== undefined && { hsnCode: safeHsn }),
          ...(weightGrams !== undefined && { weightGrams: Math.max(1, Math.floor(Number(weightGrams))) }),
          ...(metaPixelIdOverride !== undefined && { metaPixelIdOverride: String(metaPixelIdOverride || '') }),
          ...(gaMeasurementIdOverride !== undefined && { gaMeasurementIdOverride: String(gaMeasurementIdOverride || '') }),
          ...(tiktokPixelIdOverride !== undefined && { tiktokPixelIdOverride: String(tiktokPixelIdOverride || '') }),
          ...(customPixelJson !== undefined && { customPixelJson: String(customPixelJson || '{}') }),
        },
      });

      // Update productCount if subcategory changed
      if (subcategoryId && subcategoryId !== existing.subcategoryId) {
        await tx.subcategory.update({
          where: { id: existing.subcategoryId },
          data: { productCount: { decrement: 1 } },
        });
        await tx.subcategory.update({
          where: { id: subcategoryId },
          data: { productCount: { increment: 1 } },
        });
      }

      // Sync ProductFeature junction records
      await tx.productFeature.deleteMany({ where: { productId } });
      if (featureIds.length > 0) {
        const overrides = productFeatureOverrides || {};
        await tx.productFeature.createMany({
          data: featureIds.map((fId, idx) => ({
            productId,
            featureId: fId,
            order: idx,
            required: false,
            options: JSON.stringify(overrides[fId]?.options || []),
          })),
        });
      }

      // Sync bulk pricing tiers (replace all)
      await tx.bulkPricingTier.deleteMany({ where: { productId } });
      if (Array.isArray(bulkPricing) && bulkPricing.length > 0) {
        await tx.bulkPricingTier.createMany({
          data: bulkPricing.map(t => ({
            productId,
            minQuantity: Math.max(1, Math.floor(Number(t.minQuantity))),
            pricePerUnit: Math.max(0, Number(t.pricePerUnit)),
            label: t.label || '',
          })),
        });
      }

      return prod;
    });

    res.json(parseProduct(product));
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Not found' });
    if (err.code === 'P2002') return res.status(409).json({ error: 'Already exists' });
    if (err.code === 'P2003') return res.status(400).json({ error: 'Invalid reference (subcategory or unit not found)' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/:id/stock', requireAuth, requireRole('admin'), async (req, res) => {
  const { stock } = req.body;
  if (stock == null || !Number.isInteger(Number(stock)) || Number(stock) < 0) {
    return res.status(400).json({ error: 'stock must be a non-negative integer' });
  }
  try {
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: { stock: Number(stock) },
    });
    res.json(parseProduct(product));
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    // Check if any order items reference this product — prevent deletion to preserve order history
    const orderItemCount = await prisma.orderItem.count({ where: { productId: req.params.id } });
    if (orderItemCount > 0) {
      return res.status(409).json({
        error: `Cannot delete product with ${orderItemCount} existing order item(s). Set its status to "inactive" instead.`,
      });
    }

    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: req.params.id }, select: { subcategoryId: true } });
      if (!product) throw Object.assign(new Error('Not found'), { code: 'P2025' });
      await tx.product.delete({ where: { id: req.params.id } });
      await tx.subcategory.update({
        where: { id: product.subcategoryId },
        data: { productCount: { decrement: 1 } },
      });
    });
    res.json({ message: 'Deleted' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
