-- Subscription is now user-level, not per-shop
-- Drop shop FK and index
ALTER TABLE "Subscription" DROP CONSTRAINT IF EXISTS "Subscription_shopId_fkey";
DROP INDEX IF EXISTS "Subscription_shopId_idx";
ALTER TABLE "Subscription" DROP COLUMN IF EXISTS "shopId";
