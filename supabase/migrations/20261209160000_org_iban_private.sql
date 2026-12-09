-- The company IBAN stops being readable from the organizations table: a
-- plain employee could otherwise read it through the API even though the app
-- never shows it to them. Members get every other column; the IBAN comes from
-- org_iban() (20261209150000_org_iban_function.sql), to the roles that need it.
-- Edge functions use the service role and are not affected.
--
-- To apply only once the app reading organizations column by column
-- (lib/orgColumns.ts) and the Stripe functions without organizations(*) are
-- deployed: the previous app version selects organizations(*) and would fail.
--
-- From now on, a column added to organizations must also be granted:
--   grant select (new_column) on public.organizations to authenticated, anon;

revoke select on public.organizations from authenticated, anon;
grant select (id, name, trade, logo_url, signature_url, address, ide_number, plan_id, created_at, updated_at, phone, email, website, default_vat_rate, devis_validity_days, devis_terms, devis_template, stripe_customer_id, stripe_subscription_id, subscription_status, enabled_modules, plan_selected, brand_color, logo_placement, footer_text, street, postal_code, locality, hourly_cost, devis_email_message, facture_email_message, email_signature, payroll_km_rate_chf, payroll_payday, extra_work_email_message, facture_reminder_message_upcoming, facture_reminder_message_overdue, trial_ends_at, is_internal, internal_label, promo_code_used, trial_used, locale, is_complimentary, trial_ended_email_sent_at, signup_reminder_email_sent_at, vat_liable, vat_method, vat_basis_default, vat_periodicity, vat_liable_since, vat_rounding, onboarding_completed, payment_failed_email_sent_at, signup_utm_source, signup_utm_medium, signup_utm_campaign, signup_utm_content, signup_utm_term, signup_gclid, signup_referrer, work_term, trade_specialties, default_project_modules, closure_periods, signup_visitor_id, signup_landing_path, signup_landing_referrer, signup_first_seen_at, signup_host, acquisition_source, acquisition_detail, acquisition_answered_at, client_address_position, client_address_offset_x_mm, client_address_offset_y_mm, brand_accent_color) on public.organizations to authenticated, anon;
