-- Restore digest columns dropped by the e2e_all_features consolidation migration.
-- These columns were originally added in 20260424091608_b2b_features but the
-- subsequent StoreSettings table rebuild did not preserve them.

ALTER TABLE "StoreSettings" ADD COLUMN "digestEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StoreSettings" ADD COLUMN "digestHourLocal" INTEGER NOT NULL DEFAULT 9;
ALTER TABLE "StoreSettings" ADD COLUMN "digestTimezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata';
