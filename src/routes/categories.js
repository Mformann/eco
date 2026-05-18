import crypto from "node:crypto";
import express from "express";
import prisma from "../lib/prisma.js";
import logger from "../lib/logger.js";
import { generateSlug } from "../lib/slug.js";
import requireAuth from "../middleware/requireAuth.js";
import requireRole from "../middleware/requireRole.js";

const router = express.Router();

const parseCategory = (cat) => {
  let subcategories;
  try {
    subcategories = JSON.parse(cat.subcategories);
  } catch {
    subcategories = [];
  }
  return { ...cat, subcategories };
};

router.get("/", async (_req, res) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
      include: { _count: { select: { subs: true } } },
    });
    res.json(
      categories.map((cat) => {
        const parsed = parseCategory(cat);
        // Use live count from relation instead of fragile denormalized field
        parsed.subcategoryCount = cat._count?.subs ?? parsed.subcategoryCount;
        delete parsed._count;
        return parsed;
      }),
    );
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/slug/:slug", async (req, res) => {
  try {
    const include = req.query.include === "subcategories";
    const category = await prisma.category.findUnique({
      where: { slug: req.params.slug },
      ...(include
        ? {
            include: {
              subs: {
                orderBy: [{ order: "asc" }, { name: "asc" }],
                include: { _count: { select: { products: true } } },
              },
            },
          }
        : {}),
    });
    if (!category) return res.status(404).json({ error: "Not found" });
    if (include) {
      const { subs, subcategories: _ids, ...rest } = category;
      const cleanedSubs = subs.map((s) => {
        const { _count, ...sRest } = s;
        return { ...sRest, productCount: _count?.products ?? sRest.productCount };
      });
      // Live subcategory count from relation, never the denormalized field
      return res.json({
        ...rest,
        subcategories: cleanedSubs,
        subcategoryCount: cleanedSubs.length,
      });
    }
    res.json(parseCategory(category));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const include = req.query.include === "subcategories";
    const category = await prisma.category.findUnique({
      where: { id: req.params.id },
      ...(include && { include: { subs: true } }),
    });
    if (!category) return res.status(404).json({ error: "Not found" });
    if (include) {
      const { subs, subcategories: _ids, ...rest } = category;
      return res.json({ ...rest, subcategories: subs });
    }
    res.json(parseCategory(category));
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const { name, image } = req.body;
    const slug = generateSlug(name);
    const id = `cat-${crypto.randomUUID()}`;
    const max = await prisma.category.aggregate({ _max: { order: true } });
    const nextOrder = (max._max.order ?? -1) + 1;
    const category = await prisma.category.create({
      data: {
        id,
        name,
        slug,
        image: image || "",
        subcategoryCount: 0,
        subcategories: "[]",
        order: nextOrder,
      },
    });
    res.status(201).json(parseCategory(category));
  } catch (err) {
    if (err.code === "P2002")
      return res.status(409).json({ error: "Already exists" });
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Reorder: swap `order` value with the immediate neighbour up or down.
router.patch(
  "/:id/reorder",
  requireAuth,
  requireRole("admin"),
  async (req, res) => {
    try {
      const direction = req.body?.direction;
      if (direction !== "up" && direction !== "down") {
        return res
          .status(400)
          .json({ error: 'direction must be "up" or "down"' });
      }
      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.category.findUnique({
          where: { id: req.params.id },
          select: { id: true, order: true },
        });
        if (!current) return { status: 404, body: { error: "Not found" } };
        const neighbour =
          direction === "up"
            ? await tx.category.findFirst({
                where: { order: { lt: current.order } },
                orderBy: [{ order: "desc" }, { id: "desc" }],
                select: { id: true, order: true },
              })
            : await tx.category.findFirst({
                where: { order: { gt: current.order } },
                orderBy: [{ order: "asc" }, { id: "asc" }],
                select: { id: true, order: true },
              });
        if (!neighbour)
          return { status: 400, body: { error: "Already at edge" } };
        await tx.category.update({
          where: { id: current.id },
          data: { order: neighbour.order },
        });
        await tx.category.update({
          where: { id: neighbour.id },
          data: { order: current.order },
        });
        return { status: 204 };
      });
      if (result.status === 204) return res.status(204).end();
      return res.status(result.status).json(result.body);
    } catch (err) {
      logger.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  },
);

router.put("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const { name, image, slug } = req.body;
    const category = await prisma.category.update({
      where: { id: req.params.id },
      data: { name, image, ...(slug && { slug }) },
    });
    res.json(parseCategory(category));
  } catch (err) {
    if (err.code === "P2025")
      return res.status(404).json({ error: "Not found" });
    if (err.code === "P2002")
      return res.status(409).json({ error: "Already exists" });
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    // Safety check: count children that would be cascade-deleted
    const subcategoryCount = await prisma.subcategory.count({
      where: { categoryId: req.params.id },
    });
    const productCount =
      subcategoryCount > 0
        ? await prisma.product.count({
            where: { subcategory: { categoryId: req.params.id } },
          })
        : 0;

    if (
      (subcategoryCount > 0 || productCount > 0) &&
      req.query.force !== "true"
    ) {
      return res.status(409).json({
        error: `Cannot delete: category has ${subcategoryCount} subcategorie(s) and ${productCount} product(s). Add ?force=true to confirm cascade deletion.`,
        subcategoryCount,
        productCount,
      });
    }

    await prisma.category.delete({ where: { id: req.params.id } });
    res.json({ message: "Deleted" });
  } catch (err) {
    if (err.code === "P2025")
      return res.status(404).json({ error: "Not found" });
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
