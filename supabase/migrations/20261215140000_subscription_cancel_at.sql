-- When a cancellation is scheduled in Stripe (end of period), the billing
-- page now says so ("Votre abonnement sera résilié le …") and offers to
-- undo it, instead of letting the customer go through the cancel flow a
-- second time. Written only by stripe-webhook / stripe-portal (service role);
-- members may read it.
alter table public.organizations add column if not exists subscription_cancel_at timestamptz;
grant select (subscription_cancel_at) on public.organizations to authenticated, anon;
