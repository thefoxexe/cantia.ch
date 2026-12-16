-- Le lien d'équipe notifie les admins avec le type 'team_link_joined',
-- absent de la contrainte : rejoindre via le lien échouait.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array[
  'devis_stale_draft','devis_expiring_soon','facture_overdue','recurring_expense_due',
  'extra_work_accepted','feed_message','devis_accepted','join_request_received',
  'payslip_ready','devis_bounced','devis_viewed','fiduciary_access_request',
  'fiduciary_access_update','fiduciary_request','email_bounced','email_replied',
  'facture_viewed','relief_ready','relief_failed','mandate_invoices_ready',
  'team_link_joined'
]::text[])) not valid;
