-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Product" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "subcategoryId" TEXT NOT NULL,
    "images" TEXT NOT NULL DEFAULT '[]',
    "basePrice" REAL NOT NULL,
    "unit" TEXT NOT NULL,
    "features" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'active',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "seoTitle" TEXT NOT NULL DEFAULT '',
    "metaDescription" TEXT NOT NULL DEFAULT '',
    "slug" TEXT,
    "keywords" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "sku" TEXT,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 5,
    "gstRate" REAL NOT NULL DEFAULT 18,
    "hsnCode" TEXT NOT NULL DEFAULT '',
    "weightGrams" INTEGER NOT NULL DEFAULT 500,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Product_subcategoryId_fkey" FOREIGN KEY ("subcategoryId") REFERENCES "Subcategory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Product" ("basePrice", "description", "featured", "features", "gstRate", "hsnCode", "id", "images", "keywords", "lowStockThreshold", "metaDescription", "name", "seoTitle", "sku", "slug", "status", "stock", "subcategoryId", "unit", "weightGrams") SELECT "basePrice", "description", "featured", "features", "gstRate", "hsnCode", "id", "images", "keywords", "lowStockThreshold", "metaDescription", "name", "seoTitle", "sku", "slug", "status", "stock", "subcategoryId", "unit", "weightGrams" FROM "Product";
DROP TABLE "Product";
ALTER TABLE "new_Product" RENAME TO "Product";
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");
CREATE INDEX "Product_subcategoryId_idx" ON "Product"("subcategoryId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
