-- Wipe all shop data, keeping only lookups (Medicine, Module, AppVersion),
-- global system groups, address templates, and the superadmin user.
-- Shop deletion cascades to ~40 dependent tables via ON DELETE CASCADE.
-- Global groups (shopId IS NULL) survive.
--
-- Usage:
--   psql -h 127.0.0.1 -U postgres -d hissaabbook -f scripts/clean-db.sql

BEGIN;
DELETE FROM "CreditConsumption";
DELETE FROM "CreditBalanceCorrection";
DELETE FROM "Shop";
DELETE FROM "User" WHERE "isSuperAdmin" = false;
COMMIT;

SELECT 'Medicine' AS tbl, count(*) FROM "Medicine"
UNION ALL SELECT 'Module', count(*) FROM "Module"
UNION ALL SELECT 'AppVersion', count(*) FROM "AppVersion"
UNION ALL SELECT 'User', count(*) FROM "User"
UNION ALL SELECT 'Shop', count(*) FROM "Shop"
UNION ALL SELECT 'Item', count(*) FROM "Item"
UNION ALL SELECT 'Account', count(*) FROM "Account"
UNION ALL SELECT 'Group (global)', count(*) FROM "Group" WHERE "shopId" IS NULL;
