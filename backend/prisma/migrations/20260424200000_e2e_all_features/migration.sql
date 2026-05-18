-- CreateTable
CREATE TABLE "SupportMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "name" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "subject" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "orderId" TEXT NOT NULL DEFAULT '',
    "offline" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'new',
    "readAt" DATETIME,
    "repliedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupportMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Wallet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "balance" REAL NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Wallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WalletLedger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "walletId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "reason" TEXT NOT NULL,
    "orderId" TEXT,
    "referenceId" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WalletLedger_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WalletLedger_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReturnRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "images" TEXT NOT NULL DEFAULT '[]',
    "itemsJson" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "refundAmount" REAL NOT NULL DEFAULT 0,
    "refundMethod" TEXT NOT NULL DEFAULT 'wallet',
    "rejectionReason" TEXT NOT NULL DEFAULT '',
    "reviewedBy" TEXT,
    "reviewedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ReturnRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReturnRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LoyaltyAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "balance" INTEGER NOT NULL DEFAULT 0,
    "lifetime" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LoyaltyAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LoyaltyLedger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "accountId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "orderId" TEXT,
    "referenceId" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LoyaltyLedger_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LoyaltyAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LoyaltyLedger_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "razorpayOrderId" TEXT NOT NULL,
    "razorpayPaymentId" TEXT NOT NULL DEFAULT '',
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "amount" REAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" TEXT NOT NULL DEFAULT 'created',
    "selectedOptions" TEXT NOT NULL DEFAULT '{}',
    "customerName" TEXT NOT NULL DEFAULT '',
    "customerEmail" TEXT NOT NULL DEFAULT '',
    "shippingAddress" TEXT NOT NULL DEFAULT '{}',
    "shippingAddressId" TEXT,
    "billingAddress" TEXT NOT NULL DEFAULT '{}',
    "billingAddressId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subtotal" REAL NOT NULL DEFAULT 0,
    "taxAmount" REAL NOT NULL DEFAULT 0,
    "shippingAmount" REAL NOT NULL DEFAULT 0,
    "totalAmount" REAL NOT NULL DEFAULT 0,
    "buyerGstin" TEXT NOT NULL DEFAULT '',
    "walletApplied" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Order" ("amount", "billingAddress", "billingAddressId", "buyerGstin", "createdAt", "currency", "customerEmail", "customerName", "id", "notes", "productId", "productName", "quantity", "razorpayOrderId", "razorpayPaymentId", "selectedOptions", "shippingAddress", "shippingAddressId", "shippingAmount", "status", "subtotal", "taxAmount", "totalAmount", "userId") SELECT "amount", "billingAddress", "billingAddressId", "buyerGstin", "createdAt", "currency", "customerEmail", "customerName", "id", "notes", "productId", "productName", "quantity", "razorpayOrderId", "razorpayPaymentId", "selectedOptions", "shippingAddress", "shippingAddressId", "shippingAmount", "status", "subtotal", "taxAmount", "totalAmount", "userId" FROM "Order";
DROP TABLE "Order";
ALTER TABLE "new_Order" RENAME TO "Order";
CREATE UNIQUE INDEX "Order_razorpayOrderId_key" ON "Order"("razorpayOrderId");
CREATE INDEX "Order_userId_idx" ON "Order"("userId");
CREATE INDEX "Order_status_idx" ON "Order"("status");
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");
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
    "metaPixelIdOverride" TEXT NOT NULL DEFAULT '',
    "gaMeasurementIdOverride" TEXT NOT NULL DEFAULT '',
    "tiktokPixelIdOverride" TEXT NOT NULL DEFAULT '',
    "customPixelJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Product_subcategoryId_fkey" FOREIGN KEY ("subcategoryId") REFERENCES "Subcategory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Product" ("basePrice", "createdAt", "description", "featured", "features", "gstRate", "hsnCode", "id", "images", "keywords", "lowStockThreshold", "metaDescription", "name", "seoTitle", "sku", "slug", "status", "stock", "subcategoryId", "unit", "weightGrams") SELECT "basePrice", "createdAt", "description", "featured", "features", "gstRate", "hsnCode", "id", "images", "keywords", "lowStockThreshold", "metaDescription", "name", "seoTitle", "sku", "slug", "status", "stock", "subcategoryId", "unit", "weightGrams" FROM "Product";
DROP TABLE "Product";
ALTER TABLE "new_Product" RENAME TO "Product";
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");
CREATE INDEX "Product_subcategoryId_idx" ON "Product"("subcategoryId");
CREATE INDEX "Product_status_idx" ON "Product"("status");
CREATE INDEX "Product_featured_idx" ON "Product"("featured");
CREATE TABLE "new_Review" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "moderatedBy" TEXT NOT NULL DEFAULT '',
    "moderatedAt" DATETIME,
    "rejectionReason" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Review_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Review_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Review" ("body", "createdAt", "id", "productId", "rating", "title", "userId", "verified") SELECT "body", "createdAt", "id", "productId", "rating", "title", "userId", "verified" FROM "Review";
DROP TABLE "Review";
ALTER TABLE "new_Review" RENAME TO "Review";
CREATE INDEX "Review_productId_idx" ON "Review"("productId");
CREATE INDEX "Review_status_idx" ON "Review"("status");
CREATE INDEX "Review_hidden_idx" ON "Review"("hidden");
CREATE UNIQUE INDEX "Review_userId_productId_key" ON "Review"("userId", "productId");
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
    "businessHoursSchedule" TEXT NOT NULL DEFAULT '[]',
    "businessTimezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "faqItems" TEXT NOT NULL DEFAULT '[]',
    "botEnabled" BOOLEAN NOT NULL DEFAULT true,
    "botGreeting" TEXT NOT NULL DEFAULT 'Hi! How can we help today?',
    "botMenuOptions" TEXT NOT NULL DEFAULT '[]',
    "supportEmail" TEXT NOT NULL DEFAULT '',
    "socialFacebook" TEXT NOT NULL DEFAULT '',
    "socialInstagram" TEXT NOT NULL DEFAULT '',
    "socialLinkedin" TEXT NOT NULL DEFAULT '',
    "socialTwitter" TEXT NOT NULL DEFAULT '',
    "heroBadge" TEXT NOT NULL DEFAULT '',
    "heroTitle" TEXT NOT NULL DEFAULT '',
    "heroSubtitle" TEXT NOT NULL DEFAULT '',
    "heroMediaUrl" TEXT NOT NULL DEFAULT '',
    "heroMediaType" TEXT NOT NULL DEFAULT 'image',
    "heroButtonText" TEXT NOT NULL DEFAULT '',
    "heroButtonLink" TEXT NOT NULL DEFAULT '',
    "heroButton2Text" TEXT NOT NULL DEFAULT '',
    "heroButton2Link" TEXT NOT NULL DEFAULT '',
    "featureHighlights" TEXT NOT NULL DEFAULT '[]',
    "ctaTitle" TEXT NOT NULL DEFAULT '',
    "ctaSubtitle" TEXT NOT NULL DEFAULT '',
    "ctaButtonText" TEXT NOT NULL DEFAULT '',
    "ctaButtonLink" TEXT NOT NULL DEFAULT '',
    "ctaButton2Text" TEXT NOT NULL DEFAULT '',
    "ctaButton2Link" TEXT NOT NULL DEFAULT '',
    "themePrimary" TEXT NOT NULL DEFAULT '#1E3A8A',
    "themeAccent" TEXT NOT NULL DEFAULT '#F97316',
    "themePatternType" TEXT NOT NULL DEFAULT 'solid',
    "themeGradientFrom" TEXT NOT NULL DEFAULT '',
    "themeGradientTo" TEXT NOT NULL DEFAULT '',
    "themeAccentGradientFrom" TEXT NOT NULL DEFAULT '',
    "themeAccentGradientTo" TEXT NOT NULL DEFAULT '',
    "themePresets" TEXT NOT NULL DEFAULT '[]',
    "metaPixelId" TEXT NOT NULL DEFAULT '',
    "googleTagManagerId" TEXT NOT NULL DEFAULT '',
    "gaMeasurementId" TEXT NOT NULL DEFAULT '',
    "googleAdsConversionId" TEXT NOT NULL DEFAULT '',
    "googleAdsConversionLabel" TEXT NOT NULL DEFAULT '',
    "tiktokPixelId" TEXT NOT NULL DEFAULT '',
    "pinterestTagId" TEXT NOT NULL DEFAULT '',
    "snapchatPixelId" TEXT NOT NULL DEFAULT '',
    "linkedinInsightTagId" TEXT NOT NULL DEFAULT '',
    "hotjarSiteId" TEXT NOT NULL DEFAULT '',
    "analyticsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "loyaltyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "loyaltyPointsPerRupee" REAL NOT NULL DEFAULT 1,
    "loyaltyRedeemRate" REAL NOT NULL DEFAULT 10,
    "loyaltyMinRedeem" INTEGER NOT NULL DEFAULT 100,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_StoreSettings" ("aboutMission", "aboutStats", "addressLine1", "addressLine2", "bankAccount", "bankIfsc", "bankName", "businessHours", "businessHoursSub", "city", "companyName", "ctaButton2Link", "ctaButton2Text", "ctaButtonLink", "ctaButtonText", "ctaSubtitle", "ctaTitle", "description", "email", "faqItems", "featureHighlights", "gstin", "heroBadge", "heroButton2Link", "heroButton2Text", "heroButtonLink", "heroButtonText", "heroMediaType", "heroMediaUrl", "heroSubtitle", "heroTitle", "id", "phone", "pincode", "sellerState", "sellerStateCode", "socialFacebook", "socialInstagram", "socialLinkedin", "socialTwitter", "state", "tagline", "teamMembers", "themeAccent", "themeAccentGradientFrom", "themeAccentGradientTo", "themeGradientFrom", "themeGradientTo", "themePatternType", "themePresets", "themePrimary", "updatedAt", "website") SELECT "aboutMission", "aboutStats", "addressLine1", "addressLine2", "bankAccount", "bankIfsc", "bankName", "businessHours", "businessHoursSub", "city", "companyName", "ctaButton2Link", "ctaButton2Text", "ctaButtonLink", "ctaButtonText", "ctaSubtitle", "ctaTitle", "description", "email", "faqItems", "featureHighlights", "gstin", "heroBadge", "heroButton2Link", "heroButton2Text", "heroButtonLink", "heroButtonText", "heroMediaType", "heroMediaUrl", "heroSubtitle", "heroTitle", "id", "phone", "pincode", "sellerState", "sellerStateCode", "socialFacebook", "socialInstagram", "socialLinkedin", "socialTwitter", "state", "tagline", "teamMembers", "themeAccent", "themeAccentGradientFrom", "themeAccentGradientTo", "themeGradientFrom", "themeGradientTo", "themePatternType", "themePresets", "themePrimary", "updatedAt", "website" FROM "StoreSettings";
DROP TABLE "StoreSettings";
ALTER TABLE "new_StoreSettings" RENAME TO "StoreSettings";
CREATE TABLE "new_VisitorEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "medium" TEXT NOT NULL DEFAULT '',
    "campaign" TEXT NOT NULL DEFAULT '',
    "keyword" TEXT NOT NULL DEFAULT '',
    "referrer" TEXT NOT NULL DEFAULT '',
    "page" TEXT NOT NULL DEFAULT '',
    "productId" TEXT,
    "productName" TEXT NOT NULL DEFAULT '',
    "ipAddress" TEXT NOT NULL DEFAULT '',
    "userAgent" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VisitorEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_VisitorEvent" ("campaign", "createdAt", "id", "keyword", "medium", "page", "productId", "productName", "referrer", "sessionId", "source") SELECT "campaign", "createdAt", "id", "keyword", "medium", "page", "productId", "productName", "referrer", "sessionId", "source" FROM "VisitorEvent";
DROP TABLE "VisitorEvent";
ALTER TABLE "new_VisitorEvent" RENAME TO "VisitorEvent";
CREATE INDEX "VisitorEvent_createdAt_idx" ON "VisitorEvent"("createdAt");
CREATE INDEX "VisitorEvent_source_idx" ON "VisitorEvent"("source");
CREATE INDEX "VisitorEvent_sessionId_idx" ON "VisitorEvent"("sessionId");
CREATE INDEX "VisitorEvent_ipAddress_idx" ON "VisitorEvent"("ipAddress");
CREATE INDEX "VisitorEvent_userId_idx" ON "VisitorEvent"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "SupportMessage_status_idx" ON "SupportMessage"("status");

-- CreateIndex
CREATE INDEX "SupportMessage_userId_idx" ON "SupportMessage"("userId");

-- CreateIndex
CREATE INDEX "SupportMessage_createdAt_idx" ON "SupportMessage"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_userId_key" ON "Wallet"("userId");

-- CreateIndex
CREATE INDEX "WalletLedger_walletId_createdAt_idx" ON "WalletLedger"("walletId", "createdAt");

-- CreateIndex
CREATE INDEX "WalletLedger_orderId_idx" ON "WalletLedger"("orderId");

-- CreateIndex
CREATE INDEX "WalletLedger_reason_idx" ON "WalletLedger"("reason");

-- CreateIndex
CREATE INDEX "ReturnRequest_status_idx" ON "ReturnRequest"("status");

-- CreateIndex
CREATE INDEX "ReturnRequest_userId_idx" ON "ReturnRequest"("userId");

-- CreateIndex
CREATE INDEX "ReturnRequest_orderId_idx" ON "ReturnRequest"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyAccount_userId_key" ON "LoyaltyAccount"("userId");

-- CreateIndex
CREATE INDEX "LoyaltyLedger_accountId_createdAt_idx" ON "LoyaltyLedger"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "LoyaltyLedger_orderId_idx" ON "LoyaltyLedger"("orderId");

-- CreateIndex
CREATE INDEX "LoyaltyLedger_reason_idx" ON "LoyaltyLedger"("reason");
