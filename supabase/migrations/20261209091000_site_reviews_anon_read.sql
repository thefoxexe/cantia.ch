-- Visitors (anon) could not read the reviews: the read policy called
-- is_platform_admin(), which anon may not execute, so the whole query
-- failed and the site and the build fell back to lib/site/reviews.json.
drop policy if exists site_reviews_read on public.site_reviews;
create policy site_reviews_read on public.site_reviews for select to anon using (visible);
create policy site_reviews_read_auth on public.site_reviews for select to authenticated using (visible or public.is_platform_admin());
