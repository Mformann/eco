-- Add guest order fields to Order model.
-- Allows visitors to complete a purchase without creating an account.

ALTER TABLE "Order" ADD COLUMN "guestEmail" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Order" ADD COLUMN "guestPhone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Order" ADD COLUMN "guestName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Order" ADD COLUMN "guestToken" TEXT;
ALTER TABLE "Order" ADD COLUMN "isGuest" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "Order_guestToken_key" ON "Order"("guestToken");

-- CreateIndex
CREATE INDEX "Order_guestToken_idx" ON "Order"("guestToken");

-- CreateIndex
CREATE INDEX "Order_isGuest_idx" ON "Order"("isGuest");
