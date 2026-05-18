-- Add typography theme settings to StoreSettings
-- Body text color, heading color, font scale, font family.

ALTER TABLE "StoreSettings" ADD COLUMN "themeTextColor" TEXT NOT NULL DEFAULT '#111827';
ALTER TABLE "StoreSettings" ADD COLUMN "themeHeadingColor" TEXT NOT NULL DEFAULT '#111827';
ALTER TABLE "StoreSettings" ADD COLUMN "themeFontScale" TEXT NOT NULL DEFAULT 'medium';
ALTER TABLE "StoreSettings" ADD COLUMN "themeFontFamily" TEXT NOT NULL DEFAULT 'Inter';
