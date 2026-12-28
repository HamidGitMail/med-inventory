-- Add maxShops column to Plan
ALTER TABLE "Plan" ADD COLUMN "maxShops" INTEGER NOT NULL DEFAULT 1;

-- Update existing seed plans with correct pricing
UPDATE "Plan" SET "amount" = 100, "periodDays" = 14, "maxShops" = 1,
  "description" = '14-day trial with ₹1 verification',
  "features" = '["All features unlocked","1 shop","Email support"]'
WHERE "slug" = 'trial';

UPDATE "Plan" SET "amount" = 500000, "periodDays" = 365, "maxShops" = 1,
  "name" = 'Single Shop',
  "description" = '1 shop — ₹5,000/year',
  "features" = '["All features","1 shop","Barcode scanning","Priority support","Data export & backup"]'
WHERE "slug" = 'yearly';

-- Remove monthly plan (all paid plans are yearly now)
DELETE FROM "Plan" WHERE "slug" = 'monthly';

-- Add multi-shop tiers
INSERT INTO "Plan" ("id", "name", "slug", "amount", "periodDays", "maxShops", "description", "features") VALUES
  ('plan_10shops', 'Up to 10 Shops', '10-shops', 1500000, 365, 10, 'Up to 10 shops — ₹15,000/year', '["Everything in Single Shop","Up to 10 shops","Multi-shop dashboard","Phone support"]'),
  ('plan_100shops', 'Up to 100 Shops', '100-shops', 3000000, 365, 100, 'Up to 100 shops — ₹30,000/year', '["Everything in 10 Shops","Up to 100 shops","Dedicated support"]'),
  ('plan_unlimited', 'Unlimited Shops', 'unlimited', 5000000, 365, -1, 'Unlimited shops — ₹50,000/year', '["Everything included","Unlimited shops","Premium support","Custom integrations"]');
