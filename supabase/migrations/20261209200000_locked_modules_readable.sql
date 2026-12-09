-- In production 20261209160000_org_iban_private.sql was applied after
-- 20261209190000_roles_levels_and_locks.sql (it waits for the app that reads
-- organizations column by column), and its table-wide revoke also dropped
-- the column grant on locked_modules. Granted again here; harmless where the
-- migrations ran in order.
grant select (locked_modules) on public.organizations to authenticated;
