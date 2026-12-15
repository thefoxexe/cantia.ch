-- Deleting an organization cascades into many org-scoped tables. Some of
-- them reference each other with plain NO ACTION / RESTRICT foreign keys
-- (accounting lines -> accounts, bank -> entry lines, payroll corrections ->
-- slips, ...). Postgres runs those checks while the cascade is still in
-- progress, so the delete failed whenever a referencing row had not been
-- removed yet (seen on 28.11: accounting_entry_lines_account_id_fkey).
-- Making them DEFERRABLE INITIALLY DEFERRED moves the check to the end of
-- the transaction: an orphan is still refused, but a full cascade succeeds.

alter table public.project_expenses alter constraint project_expenses_accounting_account_id_fkey deferrable initially deferred;
alter table public.expenses alter constraint expenses_accounting_account_id_fkey deferrable initially deferred;
alter table public.accounting_entries alter constraint accounting_entries_reversed_entry_id_fkey deferrable initially deferred;
alter table public.accounting_entries alter constraint accounting_entries_fiscal_year_id_fkey deferrable initially deferred;
alter table public.accounting_entries alter constraint accounting_entries_journal_id_fkey deferrable initially deferred;
alter table public.accounting_entry_lines alter constraint accounting_entry_lines_account_id_fkey deferrable initially deferred;
alter table public.accounting_account_mappings alter constraint accounting_account_mappings_account_id_fkey deferrable initially deferred;
alter table public.bank_accounts alter constraint bank_accounts_accounting_account_id_fkey deferrable initially deferred;
alter table public.bank_transactions alter constraint bank_transactions_matched_entry_line_id_fkey deferrable initially deferred;
alter table public.bank_rules alter constraint bank_rules_proposed_account_id_fkey deferrable initially deferred;
alter table public.bank_rules alter constraint bank_rules_proposed_project_id_fkey deferrable initially deferred;
alter table public.payroll_slips alter constraint payroll_slips_reversed_slip_id_fkey deferrable initially deferred;
alter table public.payroll_corrections alter constraint payroll_corrections_source_slip_id_fkey deferrable initially deferred;
alter table public.payroll_corrections alter constraint payroll_corrections_wage_line_id_fkey deferrable initially deferred;
alter table public.fiduciary_ext_entry_lines alter constraint fiduciary_ext_entry_lines_account_id_fkey deferrable initially deferred;

-- RESTRICT is always checked immediately, even when deferrable: switch the
-- plan revision -> file link to NO ACTION (same protection, checked at commit).
alter table public.site_plan_revisions drop constraint site_plan_revisions_file_id_fkey;
alter table public.site_plan_revisions
  add constraint site_plan_revisions_file_id_fkey foreign key (file_id) references public.files(id)
  on delete no action deferrable initially deferred;
