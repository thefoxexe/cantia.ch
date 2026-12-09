-- A member who turned on an authenticator app must give its code before
-- reaching any data, not only in the app: until then their session is at
-- level aal1 (password only), and without this anyone holding the password
-- could still query the API directly. Accounts without an authenticator app
-- are not affected; edge functions use the service role and are not either.
--
-- One restrictive policy per table (ANDed with the existing ones), on every
-- table of the public schema that has row level security, and on stored
-- files (storage.objects). A table created later must get the same policy:
--   create policy "aal2 when app on" on public.new_table as restrictive
--     for all to authenticated
--     using ((select public.security_session_ok()))
--     with check ((select public.security_session_ok()));

create or replace function public.security_session_ok()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select auth.uid() is null
    or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified' and f.factor_type = 'totp'
    );
$$;

grant execute on function public.security_session_ok() to authenticated, anon;

do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
  loop
    execute format('drop policy if exists "aal2 when app on" on public.%I', t.relname);
    execute format(
      'create policy "aal2 when app on" on public.%I as restrictive for all to authenticated using ((select public.security_session_ok())) with check ((select public.security_session_ok()))',
      t.relname
    );
  end loop;
end $$;

drop policy if exists "aal2 when app on" on storage.objects;
create policy "aal2 when app on" on storage.objects as restrictive for all to authenticated
  using ((select public.security_session_ok()))
  with check ((select public.security_session_ok()));
