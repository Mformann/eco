-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Category" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "image" TEXT NOT NULL DEFAULT '',
    "subcategoryCount" INTEGER NOT NULL DEFAULT 0,
    "subcategories" TEXT NOT NULL DEFAULT '[]',
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Category" ("createdAt", "id", "image", "name", "slug", "subcategories", "subcategoryCount") SELECT "createdAt", "id", "image", "name", "slug", "subcategories", "subcategoryCount" FROM "Category";
DROP TABLE "Category";
ALTER TABLE "new_Category" RENAME TO "Category";
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");
CREATE INDEX "Category_order_idx" ON "Category"("order");
CREATE TABLE "new_Subcategory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "categoryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "image" TEXT NOT NULL DEFAULT '',
    "productCount" INTEGER NOT NULL DEFAULT 0,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Subcategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Subcategory" ("categoryId", "createdAt", "id", "image", "name", "productCount", "slug") SELECT "categoryId", "createdAt", "id", "image", "name", "productCount", "slug" FROM "Subcategory";
DROP TABLE "Subcategory";
ALTER TABLE "new_Subcategory" RENAME TO "Subcategory";
CREATE UNIQUE INDEX "Subcategory_slug_key" ON "Subcategory"("slug");
CREATE INDEX "Subcategory_categoryId_order_idx" ON "Subcategory"("categoryId", "order");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Backfill: assign sequential `order` to existing categories (0,1,2,...) by createdAt ASC
UPDATE "Category"
SET "order" = (
  SELECT rn - 1 FROM (
    SELECT "id", ROW_NUMBER() OVER (ORDER BY "createdAt" ASC, "id" ASC) AS rn FROM "Category"
  ) ranked
  WHERE ranked."id" = "Category"."id"
);

-- Backfill: assign sequential `order` to existing subcategories partitioned by categoryId
UPDATE "Subcategory"
SET "order" = (
  SELECT rn - 1 FROM (
    SELECT "id", ROW_NUMBER() OVER (PARTITION BY "categoryId" ORDER BY "createdAt" ASC, "id" ASC) AS rn FROM "Subcategory"
  ) ranked
  WHERE ranked."id" = "Subcategory"."id"
);
