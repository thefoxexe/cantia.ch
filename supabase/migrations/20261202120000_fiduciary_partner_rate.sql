-- Cantia Partners: a fiduciary (partner_type ACCOUNTING_FIRM, activated from
-- accounting.cantia.ch) gets standard terms at once, 20 % for 12 months,
-- instead of waiting for negotiated terms. Cantia can still change them
-- for one firm afterwards (admin terms, 20261006100000).
create or replace function public.partner_profiles_fiduciary_terms()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.partner_type = 'ACCOUNTING_FIRM' and new.commission_rate is null then
    new.commission_rate := 0.20;
    new.commission_months := 12;
    new.terms_set_at := now();
    new.terms_note := coalesce(new.terms_note, 'Conditions fiduciaire standard : 20 % pendant 12 mois.');
  end if;
  return new;
end;
$$;

drop trigger if exists partner_profiles_fiduciary_terms on public.partner_profiles;
create trigger partner_profiles_fiduciary_terms
  before insert on public.partner_profiles
  for each row execute function public.partner_profiles_fiduciary_terms();
