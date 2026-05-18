import crypto from "node:crypto";
import express from "express";
import prisma from "../lib/prisma.js";
import logger from "../lib/logger.js";
import { generateSlug } from "../lib/slug.js";
import requireAuth from "../middleware/requireAuth.js";
import requireRole from "../middleware/requireRole.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const where = req.query.categoryId
      ? { categoryId: req.query.categoryId }
      : {};
    const subcategories = await prisma.subcategory.findMany({
      where,
      orderBy: [{ order: "asc" }, { name: "asc" }],
      include: { _count: { select: { products: true } } },
    });
    // Use live count from relation instead of fragile denormalized field
    res.json(
      subcategories.map((s) => {
        const { _count, ...rest } = s;
        return { ...rest, productCount: _count?.products ?? rest.productCount };
      }),
    );
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/slug/:slug", async (req, res) => {
  try {
    const include = req.query.include === "category";
    const subcategory = await prisma.subcategory.findUnique({
      where: { slug: req.params.slug },
      ...(include && { include: { category: true } }),
    });
    if (!subcategory) return res.status(404).json({ error: "Not found" });
    res.json(subcategory);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const include = req.query.include === "category";
    const subcategory = await prisma.subcategory.findUnique({
      where: { id: req.params.id },
      ...(include && { include: { category: true } }),
    });
    if (!subcategory) return res.status(404).json({ error: "Not found" });
    res.json(subcategory);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const { name, image, categoryId } = req.body;
    const slug = generateSlug(name);
    const id = `sub-${crypto.randomUUID()}`;
    // No need to manually update Category.subcategoryCount/subcategories —
    // GET /categories now uses _count from the subs relation.
    const max = await prisma.subcategory.aggregate({
      where: { categoryId },
      _max: { order: true },
    });
    const nextOrder = (max._max.order ?? -1) + 1;
    const subcategory = await prisma.subcategory.create({
      data: {
        id,
        categoryId,
        name,
        slug,
        image: image || "",
        productCount: 0,
        order: nextOrder,
      },
    });
    res.status(201).json(subcategory);
  } catch (err) {
    if (err.code === "P2002")
      return res.status(409).json({ error: "Already exists" });
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Reorder: swap `order` with neighbour scoped to the same categoryId.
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
        const current = await tx.subcategory.findUnique({
          where: { id: req.params.id },
          select: { id: true, order: true, categoryId: true },
        });
        if (!current) return { status: 404, body: { error: "Not found" } };
        const neighbour =
          direction === "up"
            ? await tx.subcategory.findFirst({
                where: {
                  categoryId: current.categoryId,
                  order: { lt: current.order },
                },
                orderBy: [{ order: "desc" }, { id: "desc" }],
                select: { id: true, order: true },
              })
            : await tx.subcategory.findFirst({
                where: {
                  categoryId: current.categoryId,
                  order: { gt: current.order },
                },
                orderBy: [{ order: "asc" }, { id: "asc" }],
                select: { id: true, order: true },
              });
        if (!neighbour)
          return { status: 400, body: { error: "Already at edge" } };
        await tx.subcategory.update({
          where: { id: current.id },
          data: { order: neighbour.order },
        });
        await tx.subcategory.update({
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
    const subcategory = await prisma.subcategory.update({
      where: { id: req.params.id },
      data: { name, image, ...(slug && { slug }) },
    });
    res.json(subcategory);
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
    // No need to manually update Category.subcategoryCount —
    // GET /categories now uses _count from the subs relation.
    await prisma.subcategory.delete({ where: { id: req.params.id } });
    res.json({ message: "Deleted" });
  } catch (err) {
    if (err.code === "P2025")
      return res.status(404).json({ error: "Not found" });
    logger.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
