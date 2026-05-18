-- CreateTable
CREATE TABLE "Enquiry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "items" TEXT NOT NULL DEFAULT '[]',
    "targetDate" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "adminResponse" TEXT NOT NULL DEFAULT '',
    "respondedBy" TEXT,
    "respondedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Enquiry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience" TEXT NOT NULL DEFAULT 'b2b',
    "sendEmail" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "AnnouncementRead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "announcementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "readAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnnouncementRead_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "Announcement" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AnnouncementRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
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
    "digestEnabled" BOOLEAN NOT NULL DEFAULT true,
    "digestHourLocal" INTEGER NOT NULL DEFAULT 9,
    "digestTimezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_StoreSettings" ("aboutMission", "aboutStats", "addressLine1", "addressLine2", "analyticsEnabled", "bankAccount", "bankIfsc", "bankName", "botEnabled", "botGreeting", "botMenuOptions", "businessHours", "businessHoursSchedule", "businessHoursSub", "businessTimezone", "city", "companyName", "ctaButton2Link", "ctaButton2Text", "ctaButtonLink", "ctaButtonText", "ctaSubtitle", "ctaTitle", "description", "email", "faqItems", "featureHighlights", "gaMeasurementId", "googleAdsConversionId", "googleAdsConversionLabel", "googleTagManagerId", "gstin", "heroBadge", "heroButton2Link", "heroButton2Text", "heroButtonLink", "heroButtonText", "heroMediaType", "heroMediaUrl", "heroSubtitle", "heroTitle", "hotjarSiteId", "id", "linkedinInsightTagId", "loyaltyEnabled", "loyaltyMinRedeem", "loyaltyPointsPerRupee", "loyaltyRedeemRate", "metaPixelId", "phone", "pincode", "pinterestTagId", "sellerState", "sellerStateCode", "snapchatPixelId", "socialFacebook", "socialInstagram", "socialLinkedin", "socialTwitter", "state", "supportEmail", "tagline", "teamMembers", "themeAccent", "themeAccentGradientFrom", "themeAccentGradientTo", "themeGradientFrom", "themeGradientTo", "themePatternType", "themePresets", "themePrimary", "tiktokPixelId", "updatedAt", "website") SELECT "aboutMission", "aboutStats", "addressLine1", "addressLine2", "analyticsEnabled", "bankAccount", "bankIfsc", "bankName", "botEnabled", "botGreeting", "botMenuOptions", "businessHours", "businessHoursSchedule", "businessHoursSub", "businessTimezone", "city", "companyName", "ctaButton2Link", "ctaButton2Text", "ctaButtonLink", "ctaButtonText", "ctaSubtitle", "ctaTitle", "description", "email", "faqItems", "featureHighlights", "gaMeasurementId", "googleAdsConversionId", "googleAdsConversionLabel", "googleTagManagerId", "gstin", "heroBadge", "heroButton2Link", "heroButton2Text", "heroButtonLink", "heroButtonText", "heroMediaType", "heroMediaUrl", "heroSubtitle", "heroTitle", "hotjarSiteId", "id", "linkedinInsightTagId", "loyaltyEnabled", "loyaltyMinRedeem", "loyaltyPointsPerRupee", "loyaltyRedeemRate", "metaPixelId", "phone", "pincode", "pinterestTagId", "sellerState", "sellerStateCode", "snapchatPixelId", "socialFacebook", "socialInstagram", "socialLinkedin", "socialTwitter", "state", "supportEmail", "tagline", "teamMembers", "themeAccent", "themeAccentGradientFrom", "themeAccentGradientTo", "themeGradientFrom", "themeGradientTo", "themePatternType", "themePresets", "themePrimary", "tiktokPixelId", "updatedAt", "website" FROM "StoreSettings";
DROP TABLE "StoreSettings";
ALTER TABLE "new_StoreSettings" RENAME TO "StoreSettings";
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'editor',
    "status" TEXT NOT NULL DEFAULT 'active',
    "tokenVersion" INTEGER NOT NULL DEFAULT 1,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailVerificationToken" TEXT,
    "emailVerificationExpiry" DATETIME,
    "resetToken" TEXT,
    "resetTokenExpiry" DATETIME,
    "isB2B" BOOLEAN NOT NULL DEFAULT false,
    "b2bEmailsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "lastNewProductsVisitAt" DATETIME,
    "lastDigestSentAt" DATETIME,
    "accountManagerId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "User_accountManagerId_fkey" FOREIGN KEY ("accountManagerId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_User" ("createdAt", "email", "emailVerificationExpiry", "emailVerificationToken", "emailVerified", "id", "name", "password", "resetToken", "resetTokenExpiry", "role", "status", "tokenVersion") SELECT "createdAt", "email", "emailVerificationExpiry", "emailVerificationToken", "emailVerified", "id", "name", "password", "resetToken", "resetTokenExpiry", "role", "status", "tokenVersion" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "User_resetToken_idx" ON "User"("resetToken");
CREATE INDEX "User_emailVerificationToken_idx" ON "User"("emailVerificationToken");
CREATE INDEX "User_isB2B_idx" ON "User"("isB2B");
CREATE INDEX "User_accountManagerId_idx" ON "User"("accountManagerId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Enquiry_userId_idx" ON "Enquiry"("userId");

-- CreateIndex
CREATE INDEX "Enquiry_type_idx" ON "Enquiry"("type");

-- CreateIndex
CREATE INDEX "Enquiry_status_idx" ON "Enquiry"("status");

-- CreateIndex
CREATE INDEX "Enquiry_createdAt_idx" ON "Enquiry"("createdAt");

-- CreateIndex
CREATE INDEX "Announcement_publishedAt_idx" ON "Announcement"("publishedAt");

-- CreateIndex
CREATE INDEX "Announcement_expiresAt_idx" ON "Announcement"("expiresAt");

-- CreateIndex
CREATE INDEX "AnnouncementRead_userId_idx" ON "AnnouncementRead"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AnnouncementRead_userId_announcementId_key" ON "AnnouncementRead"("userId", "announcementId");
