-- Internal functions that anyone holding the public (anon) key could call.
-- The worst one: vault_upsert_secret could overwrite stored secrets, such as
-- a client's Bexio or calendar tokens. Its earlier revoke (20260828140000)
-- was lost when the function was recreated. All these are only called by
-- other SECURITY DEFINER functions, triggers, cron or edge functions with
-- the service role, so removing public access changes nothing for the app.
revoke execute on function public.vault_upsert_secret(text, text) from public, anon, authenticated;
grant execute on function public.vault_upsert_secret(text, text) to service_role;

revoke execute on function public.convert_extra_work_to_facture_internal(uuid) from public, anon, authenticated;
revoke execute on function public.generate_scheduled_notifications() from public, anon, authenticated;
revoke execute on function public.seed_accounting_defaults(uuid) from public, anon, authenticated;
revoke execute on function public.seed_default_account_mappings(uuid) from public, anon, authenticated;
revoke execute on function public.seed_standard_payroll_catalog(uuid) from public, anon, authenticated;
revoke execute on function public.seed_standard_payroll_wage_types(uuid) from public, anon, authenticated;
revoke execute on function public.seed_vat_codes(uuid) from public, anon, authenticated;
grant execute on function public.convert_extra_work_to_facture_internal(uuid),
  public.generate_scheduled_notifications(),
  public.seed_accounting_defaults(uuid),
  public.seed_default_account_mappings(uuid),
  public.seed_standard_payroll_catalog(uuid),
  public.seed_standard_payroll_wage_types(uuid),
  public.seed_vat_codes(uuid) to service_role;
