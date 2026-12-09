-- Reviews shown on the public site (home page band and hero line), copied by
-- hand from Cantia's Trustpilot page by a platform admin (super admin, page
-- « Avis »). Readable by everyone (the site is public), written only by
-- platform admins.

create table if not exists public.site_reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rating smallint not null check (rating between 1 and 5),
  title text not null default '',
  body text not null,
  review_date date not null,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row: the Trustpilot score shown under the hero buttons. Null rating:
-- the line falls back to the reviews themselves (« 4 avis, tous 5 étoiles »).
create table if not exists public.site_review_settings (
  id boolean primary key default true check (id),
  rating numeric(2, 1) check (rating between 1 and 5),
  show_in_hero boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.site_review_settings (id) values (true) on conflict do nothing;

alter table public.site_reviews enable row level security;
alter table public.site_review_settings enable row level security;

create policy site_reviews_read on public.site_reviews for select using (visible or public.is_platform_admin());
create policy site_reviews_admin_insert on public.site_reviews for insert with check (public.is_platform_admin());
create policy site_reviews_admin_update on public.site_reviews for update using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy site_reviews_admin_delete on public.site_reviews for delete using (public.is_platform_admin());
create policy site_review_settings_read on public.site_review_settings for select using (true);
create policy site_review_settings_admin_update on public.site_review_settings for update using (public.is_platform_admin()) with check (public.is_platform_admin());

grant select on public.site_reviews, public.site_review_settings to anon, authenticated;
grant insert, update, delete on public.site_reviews to authenticated;
grant update on public.site_review_settings to authenticated;

-- The four reviews published so far, word for word (typos included).
insert into public.site_reviews (name, rating, title, body, review_date)
select * from (values
  ('Thomas B', 5::smallint, 'Bon logiciel et bon service client', 'Pour le moment ça fait bien le job. Le service client est au top et l''équipe écoute nos besoins pour faire évoluer le logiciel. C''est un plus de sentir que son avis est prit en compte. Merci', date '2026-12-08'),
  ('Nicolas', 5::smallint, '', 'J''utilise Cantia de plus en plus en interne afin d''utiliser plus que ça. Le changement vaut la peine', date '2026-12-08'),
  ('Anthony', 5::smallint, 'Logiciel très complet', 'Logiciel très complet ! Tout au même endroit pour pas me perdre, c''est ce qu''il me fallait', date '2026-12-07'),
  ('Flo', 5::smallint, 'Tres bonne application', 'Application très intuitive et simple d''utilisation. Ca m''a aidé pour différents projets. Je recommande.', date '2026-12-03')
) as v(name, rating, title, body, review_date)
where not exists (select 1 from public.site_reviews);
