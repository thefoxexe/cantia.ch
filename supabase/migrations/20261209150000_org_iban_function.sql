-- The company IBAN for the members who need it: the owner and the admins,
-- and the custom roles that see the finances, make quotes and invoices or
-- run payroll (QR-bills, payment files, salary payments). Everyone else gets
-- null. The app reads the IBAN through this function only; the column itself
-- stops being readable in 20261209160000_org_iban_private.sql.
create or replace function public.org_iban(p_org uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select o.iban
  from public.organizations o
  where o.id = p_org
    and (
      public.is_org_admin(p_org)
      or public.can_view_org_finances(p_org)
      or public.can_manage_org_devis(p_org)
      or public.can_manage_org_payroll(p_org)
    );
$$;

revoke all on function public.org_iban(uuid) from public, anon;
grant execute on function public.org_iban(uuid) to authenticated;
