-- Reviews and rating reach search engines and AI assistants (JSON-LD,
-- llms.txt) only through a site build. Every change in the super admin
-- (site_reviews, site_review_settings) asks for one; a cron job calls the
-- Netlify build hook two minutes after the last change, so a series of
-- edits gives a single build. The hook URL is set from the Avis page and
-- never readable from the client.

create table if not exists public.site_rebuild (
  id boolean primary key default true check (id),
  hook_url text,
  requested_at timestamptz,
  sent_at timestamptz,
  last_status int
);
insert into public.site_rebuild (id) values (true) on conflict do nothing;
alter table public.site_rebuild enable row level security;
-- No policy: reads and writes only through the functions below.

create or replace function public.request_site_rebuild()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.site_rebuild set requested_at = now() where id;
  return null;
end;
$$;

drop trigger if exists trg_site_reviews_rebuild on public.site_reviews;
create trigger trg_site_reviews_rebuild after insert or update or delete on public.site_reviews
  for each statement execute function public.request_site_rebuild();
drop trigger if exists trg_site_review_settings_rebuild on public.site_review_settings;
create trigger trg_site_review_settings_rebuild after insert or update or delete on public.site_review_settings
  for each statement execute function public.request_site_rebuild();

-- Called by cron every minute: sends the build once the edits have settled.
create or replace function public.send_site_rebuild()
returns void language plpgsql security definer set search_path = public as $$
declare r public.site_rebuild;
begin
  select * into r from public.site_rebuild where id for update;
  if r.hook_url is null or r.requested_at is null then return; end if;
  if r.sent_at is not null and r.sent_at >= r.requested_at then return; end if;
  if r.requested_at > now() - interval '2 minutes' then return; end if;
  perform net.http_post(url := r.hook_url, headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);
  update public.site_rebuild set sent_at = now() where id;
end;
$$;
revoke all on function public.send_site_rebuild() from public, anon, authenticated;

select cron.unschedule('site-rebuild') where exists (select 1 from cron.job where jobname = 'site-rebuild');
select cron.schedule('site-rebuild', '* * * * *', $$ select public.send_site_rebuild(); $$);

-- Super admin: status (never the URL), set the hook, rebuild now.
create or replace function public.admin_site_rebuild_status()
returns table (configured boolean, requested_at timestamptz, sent_at timestamptz)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Accès refusé'; end if;
  return query select r.hook_url is not null, r.requested_at, r.sent_at from public.site_rebuild r where r.id;
end;
$$;

create or replace function public.admin_set_site_rebuild_hook(p_url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Accès refusé'; end if;
  if p_url is not null and p_url !~ '^https://api\.netlify\.com/build_hooks/[A-Za-z0-9]+$' then
    raise exception 'Lien attendu : https://api.netlify.com/build_hooks/…';
  end if;
  update public.site_rebuild set hook_url = p_url where id;
end;
$$;

create or replace function public.admin_request_site_rebuild()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Accès refusé'; end if;
  -- Backdated so the next cron run sends it.
  update public.site_rebuild set requested_at = now() - interval '3 minutes' where id;
end;
$$;

revoke all on function public.admin_site_rebuild_status() from public, anon;
revoke all on function public.admin_set_site_rebuild_hook(text) from public, anon;
revoke all on function public.admin_request_site_rebuild() from public, anon;
grant execute on function public.admin_site_rebuild_status() to authenticated;
grant execute on function public.admin_set_site_rebuild_hook(text) to authenticated;
grant execute on function public.admin_request_site_rebuild() to authenticated;
