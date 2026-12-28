-- Plan table for dynamic subscription plans
CREATE TABLE "Plan" (
    "id"          TEXT NOT NULL PRIMARY KEY,
    "name"        TEXT NOT NULL,
    "slug"        TEXT NOT NULL,
    "amount"      INTEGER NOT NULL,
    "periodDays"  INTEGER NOT NULL,
    "description" TEXT,
    "features"    TEXT,
    "isActive"    BOOLEAN NOT NULL DEFAULT true,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Plan_slug_key" ON "Plan"("slug");

-- Migrate Subscription: drop enum column, add planId FK and planName
ALTER TABLE "Subscription" ADD COLUMN "planId" TEXT;
ALTER TABLE "Subscription" ADD COLUMN "planName" TEXT NOT NULL DEFAULT 'TRIAL';

-- Copy existing plan enum values to planName
UPDATE "Subscription" SET "planName" = "plan"::text;

-- Drop the enum column and type
ALTER TABLE "Subscription" DROP COLUMN "plan";
DROP TYPE IF EXISTS "SubscriptionPlan";

-- Add FK and index
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_planId_fkey"
  FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Subscription_planId_idx" ON "Subscription"("planId");

-- Seed default plans
INSERT INTO "Plan" ("id", "name", "slug", "amount", "periodDays", "description", "features") VALUES
  ('plan_trial', 'Free Trial', 'trial', 100, 14, '14-day trial with ₹1 verification', '["All features unlocked","1 shop","Up to 500 items","Email support"]'),
  ('plan_monthly', 'Monthly', 'monthly', 50000, 30, 'Pay as you go, cancel anytime', '["Unlimited items & accounts","Multi-shop support","Medicine catalog access","Barcode scanning","Priority support"]'),
  ('plan_yearly', 'Yearly', 'yearly', 500000, 365, 'Save ₹1,000 — best value', '["Everything in Monthly","2 months free","Data export & backup","Phone support"]');
