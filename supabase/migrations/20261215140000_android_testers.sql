-- Android beta (Google Play internal / closed testing): visitors of the
-- "Ordinateur & téléphone" page leave the e-mail of their Google account;
-- the team adds them by hand to the testers list in the Play Console.
-- Same pattern as blog_leads: anyone can sign up through the function,
-- nobody can read the table back except a platform admin.
create table if not exists public.android_testers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 6 and 320 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text check (name is null or char_length(name) <= 120),
  locale text check (locale in ('fr', 'de', 'it')),
  created_at timestamptz not null default now(),
  added_at timestamptz
);
alter table public.android_testers enable row level security;

-- Sign-up from the site. The same address twice is accepted silently, so the
-- form never tells whether an address is already on the list.
create or replace function public.join_android_beta(p_email text, p_name text default null, p_locale text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(p_email));
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 320 then
    raise exception 'invalid email';
  end if;
  insert into public.android_testers (email, name, locale)
  values (v_email, nullif(left(trim(coalesce(p_name, '')), 120), ''), case when p_locale in ('fr', 'de', 'it') then p_locale end)
  on conflict (email) do nothing;
end;
$$;
revoke execute on function public.join_android_beta(text, text, text) from public;
grant execute on function public.join_android_beta(text, text, text) to anon, authenticated;

create or replace function public.admin_list_android_testers()
returns setof public.android_testers
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'access denied: not a platform admin';
  end if;
  return query select * from public.android_testers order by created_at desc;
end;
$$;
revoke execute on function public.admin_list_android_testers() from public, anon;
grant execute on function public.admin_list_android_testers() to authenticated;

-- Ticked once the address is in the Play Console testers list.
create or replace function public.admin_set_android_tester_added(p_id uuid, p_added boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'access denied: not a platform admin';
  end if;
  update public.android_testers set added_at = case when p_added then now() end where id = p_id;
end;
$$;
revoke execute on function public.admin_set_android_tester_added(uuid, boolean) from public, anon;
grant execute on function public.admin_set_android_tester_added(uuid, boolean) to authenticated;

create or replace function public.admin_delete_android_tester(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'access denied: not a platform admin';
  end if;
  delete from public.android_testers where id = p_id;
end;
$$;
revoke execute on function public.admin_delete_android_tester(uuid) from public, anon;
grant execute on function public.admin_delete_android_tester(uuid) to authenticated;
