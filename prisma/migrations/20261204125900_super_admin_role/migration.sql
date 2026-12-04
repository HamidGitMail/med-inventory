-- Adds the SUPER_ADMIN role. Kept in its own migration so the value is committed
-- before 20261204130000_super_admin uses it.

alter type "UserRole" add value if not exists 'SUPER_ADMIN';
