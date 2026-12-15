-- A double click (or a retry after a slow network) on "Créer mon
-- entreprise" used to create the same company several times. The call is
-- now idempotent per user: concurrent calls are serialised with an advisory
-- lock, and a company with the same name that this user created as owner in
-- the last 10 minutes is returned instead of a new one.
create or replace function public.create_organization(
  org_name text,
  org_trade text default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_utm_content text default null,
  p_utm_term text default null,
  p_gclid text default null,
  p_referrer text default null
)
returns public.organizations
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  new_org public.organizations;
  owner_full_name text;
  owner_locale text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('create_organization:' || auth.uid()::text, 0));

  select o.* into new_org
    from public.organizations o
    join public.organization_members m on m.organization_id = o.id
   where m.user_id = auth.uid()
     and m.role = 'owner'
     and lower(btrim(o.name)) = lower(btrim(org_name))
     and o.created_at > now() - interval '10 minutes'
   order by o.created_at desc
   limit 1;
  if found then
    return new_org;
  end if;

  select coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), u.email, ''),
         coalesce(nullif(u.raw_user_meta_data ->> 'locale', ''), 'fr')
    into owner_full_name, owner_locale
    from auth.users u
    where u.id = auth.uid();

  insert into public.organizations (
    name, trade,
    signup_utm_source, signup_utm_medium, signup_utm_campaign,
    signup_utm_content, signup_utm_term, signup_gclid, signup_referrer
  ) values (
    org_name, org_trade,
    p_utm_source, p_utm_medium, p_utm_campaign,
    p_utm_content, p_utm_term, p_gclid, p_referrer
  )
  returning * into new_org;

  insert into public.organization_members (organization_id, user_id, role, full_name, locale)
  values (new_org.id, auth.uid(), 'owner', owner_full_name, owner_locale);

  insert into public.pdf_templates (organization_id, name, kind, base_layout, is_default, sections) values
    (new_org.id, 'Rapport de chantier standard', 'report', 'classic', true, '["intro","photos","signature"]'::jsonb),
    (new_org.id, 'Classique', 'devis', 'classic', true, '[]'::jsonb),
    (new_org.id, 'Moderne', 'devis', 'moderne', false, '[]'::jsonb),
    (new_org.id, 'Minimal', 'devis', 'minimal', false, '[]'::jsonb),
    (new_org.id, 'Structuré', 'devis', 'structure', false, '[]'::jsonb);

  return new_org;
end;
$function$;
