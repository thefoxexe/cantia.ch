-- « Réinitialiser les données » : efface le contenu d'une entreprise
-- (clients, chantiers, devis, factures, salaires, comptabilité, banque…)
-- sans toucher à l'entreprise elle-même, à ses membres ni à son abonnement,
-- puis renvoie à l'onboarding des modules.
--
-- Ce qui reste : la ligne organizations (formule, Stripe, identité, logo),
-- les membres, rôles et invitations, l'historique d'abonnement et
-- d'e-mails de facturation, les journaux de sécurité et d'admin, les
-- compteurs d'usage (IA, soumissions), la mise en route payée, l'accès
-- fiduciaire, les intégrations et les réglages (modèles PDF, formats de
-- numéros, codes TVA, plan comptable, types de salaire…).
--
-- Appelée uniquement par l'edge function delete-account (action
-- 'reset'), avec la clé service : propriétaire vérifié et code de
-- sécurité exigé là-bas. Aucun rôle client ne peut l'exécuter.

-- Le quota de soumissions compte les lignes de tender_import_jobs. Leur
-- suppression en cascade avec le chantier permettait de remettre le quota
-- à zéro en supprimant un chantier ; la ligne reste désormais, sans chantier.
alter table public.tender_import_jobs alter column project_id drop not null;
alter table public.tender_import_jobs drop constraint tender_import_jobs_project_id_fkey;
alter table public.tender_import_jobs
  add constraint tender_import_jobs_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;

create or replace function public._reset_organization_data(p_org uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if p_org is null or not exists (select 1 from public.organizations where id = p_org) then
    raise exception 'Entreprise introuvable';
  end if;

  -- L'ordre suit les clés étrangères sans « on delete » (no action).
  delete from public.payroll_corrections where organization_id = p_org;
  delete from public.payroll_slips where organization_id = p_org;
  delete from public.payroll_slip_wage_lines where organization_id = p_org;
  delete from public.payroll_runs where organization_id = p_org;
  delete from public.payroll_time_entries where organization_id = p_org;
  delete from public.payroll_absences where organization_id = p_org;
  delete from public.payroll_expenses where organization_id = p_org;
  delete from public.payroll_profile_deductions where organization_id = p_org;
  delete from public.payroll_profile_wage_rates where organization_id = p_org;
  delete from public.payroll_profiles where organization_id = p_org;
  delete from public.payroll_ghost_employees where organization_id = p_org;

  delete from public.payment_batch_items where organization_id = p_org;
  delete from public.payment_batches where organization_id = p_org;
  delete from public.bank_rules where organization_id = p_org;
  delete from public.bank_transactions where organization_id = p_org;
  delete from public.bank_statement_imports where organization_id = p_org;
  delete from public.bank_accounts where organization_id = p_org;

  delete from public.accounting_entries where organization_id = p_org;
  delete from public.accounting_audit_events where organization_id = p_org;
  delete from public.fiscal_closings where organization_id = p_org;
  delete from public.vat_declarations where organization_id = p_org;

  delete from public.site_plans where organization_id = p_org;
  delete from public.site_plan_revisions where organization_id = p_org;
  delete from public.site_plan_pages where organization_id = p_org;
  delete from public.survey_points where organization_id = p_org;
  delete from public.measured_objects where organization_id = p_org;
  delete from public.relief_item_progress where organization_id = p_org;
  delete from public.relief_worlds where organization_id = p_org;
  delete from public.quantity_allocations where organization_id = p_org;
  delete from public.position_breakdowns where organization_id = p_org;
  delete from public.metre_items where organization_id = p_org;

  delete from public.tender_audit_log where organization_id = p_org;
  delete from public.tender_position_prices where organization_id = p_org;
  delete from public.tender_positions where organization_id = p_org;
  delete from public.tender_nodes where organization_id = p_org;
  delete from public.tender_zone_labels where organization_id = p_org;
  delete from public.tender_documents where organization_id = p_org;
  delete from public.tenders where organization_id = p_org;

  delete from public.schedule_shares where organization_id = p_org;
  delete from public.schedule_items where organization_id = p_org;
  delete from public.site_schedules where organization_id = p_org;
  delete from public.planning_assignments where organization_id = p_org;

  delete from public.sales_emails where organization_id = p_org;
  delete from public.email_messages where organization_id = p_org;
  delete from public.chantier_situations where organization_id = p_org;
  delete from public.extra_works where organization_id = p_org;
  delete from public.devis_events where organization_id = p_org;
  delete from public.factures where organization_id = p_org;
  delete from public.devis where organization_id = p_org;
  delete from public.devis_trames where organization_id = p_org;
  delete from public.catalog_items where organization_id = p_org;

  delete from public.feed_entries where organization_id = p_org;
  delete from public.reports where organization_id = p_org;
  delete from public.dashboard_tasks where organization_id = p_org;
  delete from public.notifications where organization_id = p_org;
  delete from public.subcontractor_invoices where organization_id = p_org;
  delete from public.project_subcontractors where organization_id = p_org;
  delete from public.subcontractors where organization_id = p_org;
  delete from public.project_expenses where organization_id = p_org;
  delete from public.expenses where organization_id = p_org;
  delete from public.recurring_expenses where organization_id = p_org;
  delete from public.cash_snapshots where organization_id = p_org;
  delete from public.integration_mappings where organization_id = p_org;
  delete from public.integration_sync_logs where organization_id = p_org;

  delete from public.files where organization_id = p_org;
  delete from public.folders where organization_id = p_org;
  delete from public.projects where organization_id = p_org;
  delete from public.project_folders where organization_id = p_org;
  delete from public.client_notes where organization_id = p_org;
  delete from public.clients where organization_id = p_org;

  -- Les numéros de devis et de factures repartent de zéro.
  delete from public.document_number_counters where organization_id = p_org;

  update public.organizations set onboarding_completed = false, updated_at = now() where id = p_org;
end;
$$;

revoke all on function public._reset_organization_data(uuid) from public, anon, authenticated;
grant execute on function public._reset_organization_data(uuid) to service_role;

-- Fichiers à effacer du stockage après la réinitialisation. On garde le
-- logo et les éléments de marque (branding/), les photos de profil et
-- les signatures des membres.
create or replace function public._org_storage_paths_for_reset(p_org uuid)
returns table (bucket_id text, name text)
language sql
stable
security definer
set search_path to 'public', 'storage'
as $$
  select o.bucket_id, o.name
    from storage.objects o
   where o.bucket_id in ('opus-storage', 'mail-attachments')
     and o.name like p_org::text || '/%'
     and split_part(o.name, '/', 2) not in ('branding', 'avatars', 'signatures');
$$;

revoke all on function public._org_storage_paths_for_reset(uuid) from public, anon, authenticated;
grant execute on function public._org_storage_paths_for_reset(uuid) to service_role;
