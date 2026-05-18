-- Add branding image columns to StoreSettings (logo, heroImage, favicon).
-- Allows admins to upload these via the Store Settings page.

ALTER TABLE "StoreSettings" ADD COLUMN "logo" TEXT NOT NULL DEFAULT '';
ALTER TABLE "StoreSettings" ADD COLUMN "heroImage" TEXT NOT NULL DEFAULT '';
ALTER TABLE "StoreSettings" ADD COLUMN "favicon" TEXT NOT NULL DEFAULT '';
