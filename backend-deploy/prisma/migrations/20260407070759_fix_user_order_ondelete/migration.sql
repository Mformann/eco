-- CreateTable
CREATE TABLE "VisitorEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "medium" TEXT NOT NULL DEFAULT '',
    "campaign" TEXT NOT NULL DEFAULT '',
    "keyword" TEXT NOT NULL DEFAULT '',
    "referrer" TEXT NOT NULL DEFAULT '',
    "productId" TEXT,
    "productName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_StoreSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "companyName" TEXT NOT NULL DEFAULT '',
    "gstin" TEXT NOT NULL DEFAULT '',
    "sellerState" TEXT NOT NULL DEFAULT '',
    "sellerStateCode" TEXT NOT NULL DEFAULT '',
    "addressLine1" TEXT NOT NULL DEFAULT '',
    "addressLine2" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT '',
    "pincode" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "website" TEXT NOT NULL DEFAULT '',
    "bankName" TEXT NOT NULL DEFAULT '',
    "bankAccount" TEXT NOT NULL DEFAULT '',
    "bankIfsc" TEXT NOT NULL DEFAULT '',
    "tagline" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "aboutMission" TEXT NOT NULL DEFAULT '',
    "aboutStats" TEXT NOT NULL DEFAULT '[]',
    "teamMembers" TEXT NOT NULL DEFAULT '[]',
    "businessHours" TEXT NOT NULL DEFAULT '',
    "businessHoursSub" TEXT NOT NULL DEFAULT '',
    "faqItems" TEXT NOT NULL DEFAULT '[]',
    "socialFacebook" TEXT NOT NULL DEFAULT '',
    "socialInstagram" TEXT NOT NULL DEFAULT '',
    "socialLinkedin" TEXT NOT NULL DEFAULT '',
    "socialTwitter" TEXT NOT NULL DEFAULT '',
    "themePrimary" TEXT NOT NULL DEFAULT '#1E3A8A',
    "themeAccent" TEXT NOT NULL DEFAULT '#F97316',
    "themePatternType" TEXT NOT NULL DEFAULT 'solid',
    "themeGradientFrom" TEXT NOT NULL DEFAULT '',
    "themeGradientTo" TEXT NOT NULL DEFAULT '',
    "themeAccentGradientFrom" TEXT NOT NULL DEFAULT '',
    "themeAccentGradientTo" TEXT NOT NULL DEFAULT '',
    "themePresets" TEXT NOT NULL DEFAULT '[]',
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_StoreSettings" ("addressLine1", "addressLine2", "bankAccount", "bankIfsc", "bankName", "city", "companyName", "email", "gstin", "id", "phone", "pincode", "sellerState", "sellerStateCode", "state", "updatedAt", "website") SELECT "addressLine1", "addressLine2", "bankAccount", "bankIfsc", "bankName", "city", "companyName", "email", "gstin", "id", "phone", "pincode", "sellerState", "sellerStateCode", "state", "updatedAt", "website" FROM "StoreSettings";
DROP TABLE "StoreSettings";
ALTER TABLE "new_StoreSettings" RENAME TO "StoreSettings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "VisitorEvent_createdAt_idx" ON "VisitorEvent"("createdAt");

-- CreateIndex
CREATE INDEX "VisitorEvent_source_idx" ON "VisitorEvent"("source");

-- CreateIndex
CREATE INDEX "CartSession_userId_idx" ON "CartSession"("userId");

-- CreateIndex
CREATE INDEX "Order_userId_idx" ON "Order"("userId");

-- CreateIndex
CREATE INDEX "Order_status_idx" ON "Order"("status");

-- CreateIndex
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");

-- CreateIndex
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE INDEX "Review_productId_idx" ON "Review"("productId");
