-- Super admin, Trafic: signups grouped by the first page the visitor landed on
-- (organizations.signup_landing_path), with the unique visitors of that page
-- over the same period and the companies that now pay. Counts only.
create or replace function public.admin_signups_by_landing(p_days int default 90)
returns table(landing_path text, signups bigint, paying bigint, visitors bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'access denied: not a platform admin';
  end if;
  return query
    with orgs as (
      select coalesce(nullif(split_part(split_part(o.signup_landing_path, '?', 1), '#', 1), ''), '(inconnue)') as lp,
             o.subscription_status,
             coalesce(o.is_complimentary, false) as complimentary
        from public.organizations o
       where o.created_at >= now() - make_interval(days => greatest(p_days, 1))
         and not coalesce(o.is_internal, false)
    ),
    agg as (
      select lp, count(*) as signups, count(*) filter (where subscription_status = 'active' and not complimentary) as paying
        from orgs group by lp
    )
    select a.lp,
           a.signups,
           a.paying,
           (select count(distinct v.visitor_id)
              from public.site_pageviews v
             where v.path = a.lp
               and v.created_at >= now() - make_interval(days => greatest(p_days, 1))) as visitors
      from agg a
     order by a.signups desc, a.lp
     limit 50;
end;
$$;
revoke execute on function public.admin_signups_by_landing(int) from public, anon;
grant execute on function public.admin_signups_by_landing(int) to authenticated;
