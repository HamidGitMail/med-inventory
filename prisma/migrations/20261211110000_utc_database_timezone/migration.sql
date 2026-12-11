-- Timestamps: Prisma reads timestamp columns as UTC, but now() written into them followed the database timezone
-- (Asia/Calcutta). Every stored time was 5h30m ahead: login locks lasted hours and audit times were wrong.
-- The database now runs in UTC. Business dates (this month, expiry, ageing) keep the shop's IST calendar, so the
-- functions that use current_date pin their own timezone. A CREATE OR REPLACE of one of them drops that setting.
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC');
END $$;

ALTER FUNCTION hb_dashboard_monthly(text, integer) SET timezone TO 'Asia/Kolkata';
ALTER FUNCTION hb_dashboard_expense_split(text, integer, integer) SET timezone TO 'Asia/Kolkata';
ALTER FUNCTION hb_dashboard_top_items(text, integer, integer) SET timezone TO 'Asia/Kolkata';
ALTER FUNCTION hb_stock_alerts(text, integer, numeric) SET timezone TO 'Asia/Kolkata';
ALTER FUNCTION hb_invoice_stock_check(text, text, jsonb) SET timezone TO 'Asia/Kolkata';
ALTER FUNCTION hb_ageing(text, text, date) SET timezone TO 'Asia/Kolkata';
