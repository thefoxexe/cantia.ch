-- Reviews of the public site now come first from Google (the Cantia place on
-- Google Maps). Each review keeps the platform it was copied from, so the
-- four Trustpilot reviews stay labelled Trustpilot. The hero line and the
-- footer show the Google score, typed by hand in the super admin (« Avis »).

alter table public.site_reviews
  add column if not exists source text not null default 'trustpilot'
  check (source in ('google', 'trustpilot'));
alter table public.site_reviews alter column source set default 'google';

alter table public.site_review_settings
  add column if not exists google_rating numeric(2, 1) check (google_rating between 1 and 5),
  add column if not exists google_count integer check (google_count >= 0),
  add column if not exists google_url text;
