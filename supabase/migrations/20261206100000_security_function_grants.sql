-- Security audit, December 2026. Postgres lets every role (PUBLIC, so the
-- anonymous "anon" key too) execute a new function unless it is revoked.
-- These SECURITY DEFINER functions were callable without signing in:
--  - search_organizations: listed every customer company (name, id,
--    member count) to anyone with the public key;
--  - get_storage_usage_breakdown / _bytes: storage of any organization;
--  - devis_member_user_ids / finance_member_user_ids: user ids of any
--    organization's managers;
--  - sync_platform_admin_org_access, refresh_landing_stats,
--    tender_position_remeasure: internal helpers (triggers, jobs).

-- Join requests: signed-in users only, at least 3 characters.
create or replace function public.search_organizations(search_query text)
returns table(id uuid, name text, member_count bigint)
language sql security definer stable set search_path = public as $$
  select o.id, o.name, count(om.id) as member_count
  from public.organizations o
  left join public.organization_members om on om.organization_id = o.id
  where auth.uid() is not null
    and length(trim(search_query)) >= 3
    and o.name ilike '%' || trim(search_query) || '%'
  group by o.id, o.name
  order by o.name
  limit 20;
$$;
revoke all on function public.search_organizations(text) from public, anon;
grant execute on function public.search_organizations(text) to authenticated;

-- Storage page (Paramètres › Stockage): members of the organization only.
create or replace function public.get_storage_usage_breakdown(org_id uuid)
returns table(category text, bytes bigint)
language sql security definer stable set search_path = public as $$
  select
    case
      when name like org_id::text || '/reports/%/photos/%' then 'photos'
      when name like org_id::text || '/feed/%' then 'photos'
      when name like org_id::text || '/reports/%' then 'rapports'
      when name like org_id::text || '/devis/%' then 'devis_factures'
      when name like org_id::text || '/factures/%' then 'devis_factures'
      when name like org_id::text || '/projects/%/documents/%' then 'documents'
      when name like org_id::text || '/exports/%' then 'exports'
      when name like org_id::text || '/branding/%' then 'marque'
      when name like org_id::text || '/avatars/%' then 'marque'
      else 'autre'
    end as category,
    coalesce(sum((metadata->>'size')::bigint), 0)::bigint as bytes
  from storage.objects
  where bucket_id = 'opus-storage'
    and name like org_id::text || '/%'
    and public.is_org_member(org_id)
  group by 1;
$$;
revoke all on function public.get_storage_usage_breakdown(uuid) from public, anon;
grant execute on function public.get_storage_usage_breakdown(uuid) to authenticated;

-- Used by the storage quota policy: signed-in users only.
revoke all on function public.get_storage_usage_bytes(uuid) from public, anon;
grant execute on function public.get_storage_usage_bytes(uuid) to authenticated;

-- Internal helpers: called by triggers, jobs and other SECURITY DEFINER
-- functions (which run as their owner), never from the app.
revoke all on function public.devis_member_user_ids(uuid) from public, anon, authenticated;
revoke all on function public.finance_member_user_ids(uuid) from public, anon, authenticated;
revoke all on function public.sync_platform_admin_org_access(uuid) from public, anon, authenticated;
revoke all on function public.refresh_landing_stats() from public, anon, authenticated;
revoke all on function public.tender_position_remeasure(uuid) from public, anon, authenticated;

-- Uploads: the main bucket had no size limit (only the plan's storage
-- quota). 100 MB per file covers plans, videos and exports.
update storage.buckets set file_size_limit = 104857600 where id = 'opus-storage' and file_size_limit is null;
