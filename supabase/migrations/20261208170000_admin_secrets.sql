-- Values only Cantia's platform admins may read (e.g. the developer access
-- promotion code that replaces BASTIEN). The values themselves are never in
-- the repository: they are inserted directly in the database and shown in
-- the back-office (Abonnements, « Accès développeur », behind « Afficher »).
create table if not exists public.admin_secrets (
  key text primary key,
  value text not null,
  note text,
  updated_at timestamptz not null default now()
);
alter table public.admin_secrets enable row level security;
drop policy if exists "platform admins read admin secrets" on public.admin_secrets;
create policy "platform admins read admin secrets" on public.admin_secrets
  for select using (public.is_platform_admin());
revoke insert, update, delete on public.admin_secrets from anon, authenticated;
