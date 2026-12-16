-- ============================================================================
-- Migration 009: Solapur Store Card Info ("The Scent of Trust") &
-- Clean Product Deletion Preserving Historical Bill / Order Snapshots
-- ============================================================================

UPDATE "ShopSettings"
SET "shopName" = 'AMIN Perfumes',
    "tagline" = 'The Scent of Trust',
    "address" = 'Shop No.5, Rahat Central Park, Siddheshwar Peth, Kidwai Chowk, Solapur-413001.',
    "phone" = '7020754990 / 9850517086',
    "updatedAt" = now()
WHERE "id" = 'default';

ALTER TABLE "BillItem"
  ALTER COLUMN "variantId" DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS "BillItem_variantId_fkey",
  ADD CONSTRAINT "BillItem_variantId_fkey"
    FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE SET NULL;

ALTER TABLE "OrderItem"
  ALTER COLUMN "variantId" DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS "OrderItem_variantId_fkey",
  ADD CONSTRAINT "OrderItem_variantId_fkey"
    FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE SET NULL;

ALTER TABLE "StockLedger"
  ALTER COLUMN "variantId" DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS "StockLedger_variantId_fkey",
  ADD CONSTRAINT "StockLedger_variantId_fkey"
    FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';

