-- Mise en route (docs/mise-en-route.md): two one-time services, Démarrage
-- and Clé en main, bought from the app and paid by a one-time Stripe
-- Checkout (setup-order edge function). The customer fills a form and
-- uploads files; Cantia does the setup and marks the order delivered.
--
-- Clients never insert or update orders directly: the edge function creates
-- them (service role) and the webhook marks them paid. The customer only
-- reads its own orders and sends its form through submit_setup_intake().
-- Cantia's access goes through the platform admin role, never through a
-- membership (sync_platform_admin_org_access would switch the organization
-- to the unlimited plan).

-- Settings: one row. Capacity is the number of orders in progress at once
-- (paid, not yet delivered); over it, the offer shows as full.
create table if not exists public.setup_settings (
  id boolean primary key default true check (id),
  open boolean not null default true,
  max_demarrage int not null default 8,
  max_cle_en_main int not null default 3,
  launch_price_until date not null default '2027-12-31',
  updated_at timestamptz not null default now()
);
insert into public.setup_settings (id) values (true) on conflict (id) do nothing;
alter table public.setup_settings enable row level security;
drop policy if exists "platform admins manage setup settings" on public.setup_settings;
create policy "platform admins manage setup settings" on public.setup_settings
  for all using (public.is_platform_admin()) with check (public.is_platform_admin());
grant select, update on public.setup_settings to authenticated;

create table if not exists public.setup_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  offer text not null check (offer in ('demarrage', 'cle_en_main')),
  amount_chf numeric(10, 2) not null,
  price_reason text not null default 'standard' check (price_reason in ('standard', 'annual', 'launch')),
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'info_received', 'in_progress', 'review', 'delivered', 'refunded', 'canceled')),
  locale text not null default 'fr',
  created_by uuid references auth.users (id) on delete set null,
  stripe_session_id text unique,
  stripe_payment_intent text,
  intake jsonb not null default '{}'::jsonb,
  admin_note text,
  paid_at timestamptz,
  info_received_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists setup_orders_org_idx on public.setup_orders (organization_id, created_at desc);
create index if not exists setup_orders_status_idx on public.setup_orders (status);
drop trigger if exists setup_orders_updated_at on public.setup_orders;
create trigger setup_orders_updated_at before update on public.setup_orders
  for each row execute function public.set_updated_at();

alter table public.setup_orders enable row level security;
drop policy if exists "org admins read their setup orders" on public.setup_orders;
create policy "org admins read their setup orders" on public.setup_orders
  for select using (public.is_org_admin(organization_id));
drop policy if exists "platform admins manage setup orders" on public.setup_orders;
create policy "platform admins manage setup orders" on public.setup_orders
  for all using (public.is_platform_admin()) with check (public.is_platform_admin());
grant select, update on public.setup_orders to authenticated;

create table if not exists public.setup_order_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.setup_orders (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('clients', 'fournisseurs', 'catalogue', 'equipe', 'documents', 'modeles', 'autre')),
  path text not null unique,
  name text not null,
  size_bytes bigint,
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists setup_order_files_order_idx on public.setup_order_files (order_id);
alter table public.setup_order_files enable row level security;
drop policy if exists "org admins read their setup files" on public.setup_order_files;
create policy "org admins read their setup files" on public.setup_order_files
  for select using (public.is_org_admin(organization_id));
-- A file can be added (and removed) by the customer only while the order is
-- waiting for its information, and only to its own order.
drop policy if exists "org admins add setup files" on public.setup_order_files;
create policy "org admins add setup files" on public.setup_order_files
  for insert with check (
    public.is_org_admin(organization_id)
    and uploaded_by = auth.uid()
    and exists (
      select 1 from public.setup_orders o
      where o.id = order_id and o.organization_id = setup_order_files.organization_id
        and o.status in ('paid', 'info_received')
    )
  );
drop policy if exists "org admins remove setup files" on public.setup_order_files;
create policy "org admins remove setup files" on public.setup_order_files
  for delete using (
    public.is_org_admin(organization_id)
    and exists (select 1 from public.setup_orders o where o.id = order_id and o.status in ('paid', 'info_received'))
  );
drop policy if exists "platform admins manage setup files" on public.setup_order_files;
create policy "platform admins manage setup files" on public.setup_order_files
  for all using (public.is_platform_admin()) with check (public.is_platform_admin());
grant select, insert, delete on public.setup_order_files to authenticated;

-- People who wanted an offer while it was full: contacted by hand.
create table if not exists public.setup_waitlist (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  email text not null check (length(email) between 3 and 320),
  offer text not null check (offer in ('demarrage', 'cle_en_main')),
  created_at timestamptz not null default now(),
  contacted_at timestamptz
);
alter table public.setup_waitlist enable row level security;
drop policy if exists "platform admins manage setup waitlist" on public.setup_waitlist;
create policy "platform admins manage setup waitlist" on public.setup_waitlist
  for all using (public.is_platform_admin()) with check (public.is_platform_admin());
grant select, update, delete on public.setup_waitlist to authenticated;

-- Files: private bucket, path <organization_id>/<order_id>/<file>. The
-- folder is compared as text (no uuid cast, which could fail on another
-- bucket's object names while the policy is evaluated).
create or replace function public.is_org_admin_text(org text)
returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id::text = org and m.user_id = auth.uid() and m.role in ('owner', 'admin')
  );
$$;
revoke all on function public.is_org_admin_text(text) from public, anon;
grant execute on function public.is_org_admin_text(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('setup-files', 'setup-files', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "org admins read setup files" on storage.objects;
create policy "org admins read setup files" on storage.objects
  for select using (
    bucket_id = 'setup-files'
    and (public.is_platform_admin() or public.is_org_admin_text((storage.foldername(name))[1]))
  );
drop policy if exists "org admins upload setup files" on storage.objects;
create policy "org admins upload setup files" on storage.objects
  for insert with check (
    bucket_id = 'setup-files'
    and public.is_org_admin_text((storage.foldername(name))[1])
    and exists (
      select 1 from public.setup_orders o
      where o.id::text = (storage.foldername(name))[2]
        and o.organization_id::text = (storage.foldername(name))[1]
        and o.status in ('paid', 'info_received')
    )
  );
drop policy if exists "org admins remove setup files" on storage.objects;
create policy "org admins remove setup files" on storage.objects
  for delete using (
    bucket_id = 'setup-files'
    and (
      public.is_platform_admin()
      or (
        public.is_org_admin_text((storage.foldername(name))[1])
        and exists (
          select 1 from public.setup_orders o
          where o.id::text = (storage.foldername(name))[2] and o.status in ('paid', 'info_received')
        )
      )
    )
  );

-- The customer's form: saved as a draft as often as needed, then sent.
create or replace function public.submit_setup_intake(p_order_id uuid, p_intake jsonb, p_send boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare
  o public.setup_orders;
begin
  select * into o from public.setup_orders where id = p_order_id for update;
  if o.id is null or not public.is_org_admin(o.organization_id) then
    raise exception 'commande introuvable';
  end if;
  if o.status not in ('paid', 'info_received') then
    raise exception 'cette commande ne peut plus être modifiée';
  end if;
  if pg_column_size(p_intake) > 200000 then
    raise exception 'formulaire trop volumineux';
  end if;
  update public.setup_orders
  set intake = coalesce(p_intake, '{}'::jsonb),
      status = case when p_send then 'info_received' else status end,
      info_received_at = case when p_send and info_received_at is null then now() else info_received_at end
  where id = p_order_id;
end;
$$;
revoke all on function public.submit_setup_intake(uuid, jsonb, boolean) from public, anon;
grant execute on function public.submit_setup_intake(uuid, jsonb, boolean) to authenticated;

-- Orders in progress per offer, for the capacity check (setup-order).
create or replace function public.setup_orders_in_progress()
returns table (offer text, n bigint)
language sql stable security definer set search_path = public as $$
  select offer, count(*) from public.setup_orders
  where status in ('paid', 'info_received', 'in_progress', 'review')
  group by offer;
$$;
revoke all on function public.setup_orders_in_progress() from public, anon, authenticated;
