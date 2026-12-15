-- The Trustpilot score (column rating, already there) now comes with the
-- number of Trustpilot reviews, like Google. The home page shows the average
-- of both platforms weighted by their number of reviews, so reviews that are
-- not copied into site_reviews still count.
alter table public.site_review_settings
  add column if not exists trustpilot_count integer check (trustpilot_count >= 0);
