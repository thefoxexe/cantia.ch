import type { SocialScene } from './socialIllustrations';

export type OrgRole = 'owner' | 'admin' | 'member';
export type DevisStatus = 'draft' | 'ready' | 'sent' | 'accepted' | 'refused';
export type ClientType = 'particulier' | 'entreprise';

export interface Client {
  id: string;
  organization_id: string;
  type: ClientType;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  // Composed one-line address ("Rue du Lac 12, 1000 Lausanne"), kept in
  // sync with the structured fields below by the client form.
  address: string | null;
  street?: string | null;
  postal_code?: string | null;
  locality?: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DevisTrame {
  id: string;
  organization_id: string;
  name: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DevisTrameItem {
  id: string;
  trame_id: string;
  description: string;
  unit: string | null;
  unit_price: number;
  sort_order: number;
  created_at: string;
}

export interface Plan {
  id: string;
  name: string;
  storage_quota_mb: number;
  max_members: number;
  price_chf_monthly: number | null;
  price_chf_yearly: number | null;
  is_contact_only: boolean;
  max_devis_factures_per_month: number | null;
  has_customization: boolean;
  has_email_sending: boolean;
  has_planning: boolean;
  has_profitability: boolean;
  has_payroll: boolean;
  has_treasury: boolean;
  has_bexio_integration: boolean;
  max_trames: number | null;
  max_ai_uses_per_month: number | null;
  stripe_price_id: string | null;
  stripe_price_id_yearly: string | null;
  has_document_locale_override: boolean;
  has_sales_tracking?: boolean;
  // Remplir une soumission (tous les plans depuis le 07.10.2026).
  has_tenders?: boolean;
  max_tenders_per_month?: number | null;
  // Lifetime allowance instead of a monthly one (Essentiel: 1 to try).
  max_tenders_total?: number | null;
  max_org_roles?: number | null;
  // Planning de chantier (Équipe, Entreprise, Sur mesure).
  has_site_schedule?: boolean;
}

export interface Organization {
  id: string;
  name: string;
  trade: string | null;
  // What the company does inside its sector (lib/trades.ts SPECIALTIES keys).
  trade_specialties?: string[] | null;
  // Modules a new chantier starts with (null: lib/modules defaultProjectModules).
  default_project_modules?: string[] | null;
  logo_url: string | null;
  signature_url: string | null;
  address: string | null;
  street: string | null;
  postal_code: string | null;
  locality: string | null;
  ide_number: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  default_vat_rate: number;
  // VAT-registered (Comptabilité › TVA, onboarding). VAT applies only with a valid IDE too: lib/vat/vatStatus.ts
  vat_liable?: boolean;
  devis_validity_days: number;
  devis_terms: string | null;
  devis_template: string;
  brand_color: string;
  // Second colour of the document models (Angle, Plan, Épuré); null = the model's default.
  brand_accent_color?: string | null;
  logo_placement: 'left' | 'center' | 'right';
  // Client address on devis/factures: left (in the page) or right, where
  // the window of a Swiss envelope is, with a fine adjustment in mm.
  client_address_position?: 'left' | 'right';
  client_address_offset_x_mm?: number;
  client_address_offset_y_mm?: number;
  footer_text: string | null;
  iban: string | null;
  hourly_cost: number;
  payroll_km_rate_chf: number;
  payroll_payday: number;
  devis_email_message: string | null;
  facture_email_message: string | null;
  extra_work_email_message: string | null;
  facture_reminder_message_upcoming: string | null;
  facture_reminder_message_overdue: string | null;
  email_signature: string | null;
  // The org's own document/client-facing language — devis/facture PDFs and
  // client-portal links default to this, independent of any individual
  // member's personal UI locale (organization_members.locale).
  locale: 'fr' | 'de' | 'it';
  // What the company calls its jobs (lib/vocabulary.ts).
  work_term: 'chantier' | 'projet' | 'mandat' | 'dossier';
  // Null until stripe-webhook confirms a real Checkout — see
  // app/_layout.tsx's redirect-to-choose-plan gate, which checks this
  // directly. Only ever written by the webhook (service-role-only column).
  plan_id: string | null;
  // The trial end Stripe itself reports on the subscription, mirrored here
  // by stripe-webhook — null once there's no trial (or no subscription).
  trial_ends_at: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  promo_code_used: string | null;
  subscription_status: string | null;
  // End date of a cancellation scheduled in Stripe (null when none).
  subscription_cancel_at?: string | null;
  enabled_modules: string[];
  // Modules behind the identity check (Sécurité page).
  locked_modules?: string[];
  plan_selected: boolean;
  // True once the post-payment setup wizard (company profile + module
  // picks, app/(auth)/onboarding/setup.tsx) has been completed or skipped —
  // gates entry into /(app), see app/_layout.tsx. Backfilled true for every
  // org that already had a plan_id before this flow existed.
  onboarding_completed: boolean;
  // Active Stripe sub carries a 100%-off lifetime coupon — kept in sync by
  // admin-billing-overview, read by the admin org-status pill.
  is_complimentary: boolean;
  created_at: string;
  updated_at: string;
  // company closures (congés du bâtiment…) for the site planning calendar
  closure_periods?: { from: string; to: string; label: string }[] | null;
}

export interface OrganizationInvite {
  id: string;
  organization_id: string;
  token: string;
  role: OrgRole;
  created_by: string | null;
  created_at: string;
  expires_at: string;
  used_by: string | null;
  used_at: string | null;
  revoked: boolean;
  invited_email: string | null;
  // Custom role the person will have once in (members only).
  role_id?: string | null;
  // Team link: reusable, never marked used; uses_count people joined with it.
  multi_use?: boolean;
  uses_count?: number;
}

export type JoinRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface OrganizationJoinRequest {
  id: string;
  organization_id: string;
  user_id: string;
  status: JoinRequestStatus;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
}

export interface OrganizationSearchResult {
  id: string;
  name: string;
  member_count: number;
}

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  created_at: string;
}

export interface OrganizationRole {
  id: string;
  organization_id: string;
  name: string;
  color: string;
  can_view_finances: boolean;
  can_manage_devis: boolean;
  can_view_metre: boolean;
  can_view_planning: boolean;
  can_view_documents: boolean;
  can_view_subcontractors: boolean;
  can_create_projects: boolean;
  can_manage_payroll: boolean;
  can_view_survey?: boolean;
  can_view_accounting?: boolean;
  can_manage_accounting_drafts?: boolean;
  can_post_accounting_entries?: boolean;
  // Level per module (none / view / manage), see lib/permissions/modules.ts.
  levels?: Record<string, string> | null;
  created_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgRole;
  role_id: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  last_seen_at: string;
}

export interface Project {
  id: string;
  organization_id: string;
  name: string;
  client_name: string | null;
  address: string | null;
  status: string;
  cover_photo_url: string | null;
  enabled_modules: string[];
  auto_daily_report_enabled: boolean;
  // n° de chantier / mandat, the folder it is filed in, the full card
  reference: string | null;
  folder_id: string | null;
  client_id: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectFolder {
  id: string;
  organization_id: string;
  parent_id: string | null;
  name: string;
  color: string | null;
  created_by: string | null;
  created_at: string;
}

export interface ReportTemplate {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
}

// The AI-structured breakdown of a report's content — see the migration
// comment on reports.structured_content. photo_indexes are positions into
// the report's photos ordered by sort_order, not photo ids.
export interface ReportStructuredContent {
  summary: string;
  sections: { label: string; text: string; photo_indexes: number[] }[];
  attention: { text: string; photo_indexes: number[] }[];
  next_steps: string | null;
}

export interface Report {
  id: string;
  organization_id: string;
  project_id: string;
  template_id: string | null;
  title: string;
  notes: string | null;
  structured_content: ReportStructuredContent | null;
  status: 'draft' | 'generated';
  pdf_path: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReportPhoto {
  id: string;
  report_id: string;
  storage_path: string;
  caption: string | null;
  latitude: number | null;
  longitude: number | null;
  taken_at: string;
  sort_order: number;
}

export interface FeedEntry {
  id: string;
  organization_id: string;
  project_id: string;
  type: 'note' | 'photo' | 'voice';
  body: string | null;
  storage_path: string | null;
  caption: string | null;
  latitude: number | null;
  longitude: number | null;
  taken_at: string | null;
  transcript: string | null;
  duration_seconds: number | null;
  report_id: string | null;
  created_by: string | null;
  created_at: string;
  edited_at: string | null;
}

export interface ProjectExpense {
  id: string;
  organization_id: string;
  project_id: string;
  label: string;
  amount: number;
  category: string | null;
  expense_date: string | null;
  notes: string | null;
  vat_rate: number | null;
  created_by: string | null;
  created_at: string;
}

export interface PlanningAssignment {
  id: string;
  organization_id: string;
  project_id: string | null;
  member_user_id: string;
  starts_on: string;
  ends_on: string;
  // Migration 20261001110000: what it is, hours (null = all day), private.
  title?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  is_private?: boolean;
  // Migration 20261215100000: everyone on the task (member_user_id is the
  // first of them), and the repetition of a series.
  member_user_ids?: string[];
  recurrence?: import('./planning/recurrence').RecurrenceRule | null;
  recurrence_exdates?: string[];
  series_id?: string | null;
  occurrence_date?: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Devis {
  id: string;
  organization_id: string;
  project_id: string | null;
  client_id: string | null;
  number: string | null;
  client_name: string;
  client_address: string | null;
  client_email: string | null;
  notes: string | null;
  status: DevisStatus;
  vat_rate: number;
  // Explicit per-devis override of when it stops being valid — null means
  // "compute it from the org's devis_validity_days default", exactly how
  // every devis behaved before this column existed.
  valid_until: string | null;
  pdf_path: string | null;
  public_token: string;
  client_signed_at: string | null;
  client_signer_name: string | null;
  client_signature_data: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  // Bexio kb_offer display fields — informational only, refreshed by
  // syncBexioDevisStatuses(). bexio_status_id is Bexio's own raw
  // kb_item_status_id, never translated into DevisStatus (see that
  // function's header comment for why).
  bexio_document_nr: string | null;
  bexio_status_id: number | null;
  // Per-document override of the org's default document locale (see
  // organizations.locale) — null inherits the org's setting. Plan-gated,
  // see Plan.has_document_locale_override.
  locale: 'fr' | 'de' | 'it' | null;
  bexio_network_link: string | null;
}

export interface DevisItem {
  id: string;
  devis_id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  sort_order: number;
}

export type DashboardTaskCategory = 'general' | 'administratif' | 'chantier' | 'client' | 'urgent';

export interface DashboardTask {
  id: string;
  organization_id: string;
  title: string;
  category: DashboardTaskCategory;
  done: boolean;
  done_at: string | null;
  created_by: string | null;
  created_at: string;
  // Migration 20261003100000: optional chantier, due date and assignee.
  project_id?: string | null;
  due_on?: string | null;
  assigned_to?: string | null;
}

export type ExtraWorkStatus = 'draft' | 'sent' | 'accepted' | 'refused';

// Travaux supplémentaires : les extras demandés en cours de chantier
// ("tant que vous y êtes...") — mêmes primitives que Devis/DevisItem
// (lignes, numérotation TS-YYYY-NNNN, portail public + signature), pour
// qu'ils ne se perdent plus jamais entre le devis initial et la facture.
export interface ExtraWork {
  id: string;
  organization_id: string;
  project_id: string;
  client_id: string | null;
  devis_id: string | null;
  number: string | null;
  title: string;
  client_name: string;
  client_email: string | null;
  notes: string | null;
  status: ExtraWorkStatus;
  vat_rate: number;
  public_token: string;
  client_signed_at: string | null;
  client_signer_name: string | null;
  client_signature_data: string | null;
  facture_id: string | null;
  pdf_path: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  locale: 'fr' | 'de' | 'it' | null;
}

export interface ExtraWorkItem {
  id: string;
  extra_work_id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  sort_order: number;
}

export interface PublicExtraWorkPayload {
  extra_work: {
    id: string;
    number: string | null;
    title: string;
    status: ExtraWorkStatus;
    client_name: string;
    notes: string | null;
    vat_rate: number;
    created_at: string;
    client_signed_at: string | null;
    client_signer_name: string | null;
    locale: 'fr' | 'de' | 'it' | null;
  };
  items: PublicPortalItem[];
  totals: PublicPortalTotals;
  organization: PublicPortalOrganization;
}

export type FactureStatus = 'draft' | 'ready' | 'sent' | 'partial' | 'paid' | 'cancelled';

export interface Facture {
  id: string;
  organization_id: string;
  project_id: string | null;
  devis_id: string | null;
  client_id: string | null;
  template_id: string | null;
  number: string | null;
  client_name: string;
  client_address: string | null;
  client_email: string | null;
  notes: string | null;
  status: FactureStatus;
  vat_rate: number;
  due_date: string;
  paid_at: string | null;
  pdf_path: string | null;
  public_token: string;
  last_reminded_at: string | null;
  is_deposit: boolean;
  is_situation: boolean;
  situation_number: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  locale: 'fr' | 'de' | 'it' | null;
}

export type ChantierSituationStatus = 'draft' | 'finalized';

// Facturation progressive : chaque situation facture l'avancement réel de
// chaque poste d'un devis depuis la situation précédente — voir
// finalize_chantier_situation() pour comment elle se transforme en facture.
export interface ChantierSituation {
  id: string;
  organization_id: string;
  project_id: string;
  devis_id: string | null;
  number: string | null;
  situation_index: number;
  title: string;
  status: ChantierSituationStatus;
  client_name: string;
  client_email: string | null;
  vat_rate: number;
  retenue_garantie_percent: number;
  facture_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChantierSituationItem {
  id: string;
  situation_id: string;
  source_devis_item_id: string | null;
  description: string;
  unit: string | null;
  contract_quantity: number;
  unit_price: number;
  previous_percent: number;
  cumulative_percent: number;
  sort_order: number;
}

// Shapes returned by the anonymous public-portal RPCs (get_public_devis,
// accept_public_devis, get_public_facture) — deliberately separate from
// Devis/Facture/Organization since the SQL whitelists a narrow subset of
// columns rather than returning full rows to an unauthenticated caller.
export interface PublicPortalItem {
  id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  sort_order: number;
}

export interface PublicPortalOrganization {
  name: string;
  phone: string | null;
  street: string | null;
  postal_code: string | null;
  locality: string | null;
  address: string | null;
  ide_number: string | null;
  locale: 'fr' | 'de' | 'it';
}

export interface PublicPortalTotals {
  subtotal: number;
  vat: number;
  total: number;
}

export interface PublicDevisPayload {
  devis: {
    id: string;
    number: string | null;
    status: DevisStatus;
    client_name: string;
    client_address: string | null;
    notes: string | null;
    vat_rate: number;
    created_at: string;
    client_signed_at: string | null;
    client_signer_name: string | null;
    has_pdf: boolean;
    locale: 'fr' | 'de' | 'it' | null;
  };
  items: PublicPortalItem[];
  totals: PublicPortalTotals;
  organization: PublicPortalOrganization;
}

export interface PublicFacturePayload {
  facture: {
    id: string;
    number: string | null;
    status: FactureStatus;
    is_deposit: boolean;
    client_name: string;
    client_address: string | null;
    notes: string | null;
    vat_rate: number;
    due_date: string;
    paid_at: string | null;
    created_at: string;
    has_pdf: boolean;
    locale: 'fr' | 'de' | 'it' | null;
  };
  items: PublicPortalItem[];
  totals: PublicPortalTotals;
  paid: number;
  remaining: number;
  organization: PublicPortalOrganization;
}

export interface ClientDocumentSummary {
  token: string;
  number: string | null;
  status: string;
  is_deposit?: boolean;
  created_at: string;
  project_name: string | null;
  has_pdf: boolean;
}

export interface ClientDocumentsPayload {
  organization_name: string;
  organization_locale: 'fr' | 'de' | 'it';
  devis: ClientDocumentSummary[];
  factures: ClientDocumentSummary[];
}

export interface PublicPayslipSummary {
  id: string;
  year: number;
  month: number;
  status: 'validee' | 'payee';
  net_chf: number;
}

export interface PublicPayslipsPayload {
  organization_name: string;
  organization_locale: 'fr' | 'de' | 'it';
  organization_logo_url: string | null;
  employee_name: string;
  payslips: PublicPayslipSummary[];
}

export interface FactureItem {
  id: string;
  facture_id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  sort_order: number;
}

export interface FacturePayment {
  id: string;
  facture_id: string;
  amount: number;
  paid_at: string;
  created_by: string | null;
  created_at: string;
}

export interface OpusFile {
  id: string;
  organization_id: string;
  project_id: string | null;
  folder_id: string | null;
  name: string;
  storage_path: string;
  size_bytes: number;
  mime_type: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface Folder {
  id: string;
  organization_id: string;
  project_id: string;
  parent_id: string | null;
  name: string;
  created_by: string | null;
  created_at: string;
}

export interface MetreItem {
  id: string;
  organization_id: string;
  project_id: string;
  reference: string | null;
  description: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  section: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type SubcontractorAssignmentStatus = 'planifie' | 'en_cours' | 'termine' | 'annule';

export interface Subcontractor {
  id: string;
  organization_id: string;
  company_name: string;
  trade: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  insurance_doc_path: string | null;
  insurance_expires_on: string | null;
  created_by: string | null;
  created_at: string;
}

export interface ProjectSubcontractor {
  id: string;
  organization_id: string;
  project_id: string;
  subcontractor_id: string;
  task: string | null;
  status: SubcontractorAssignmentStatus;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  subcontractors?: Subcontractor;
}

export interface SubcontractorInvoice {
  id: string;
  organization_id: string;
  project_subcontractor_id: string;
  file_path: string;
  file_name: string;
  amount: number | null;
  invoice_date: string | null;
  due_date: string | null;
  paid: boolean;
  paid_at: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface PayrollWorkType {
  id: string;
  organization_id: string;
  label: string;
  hourly_rate_chf: number | null;
  sort_order: number;
  active: boolean;
  created_at: string;
}

export type PayrollExpenseUnit = 'km' | 'forfait';

// Case 13 of the official Lohnausweis — 13.1.1/13.1.2 are "effectifs" (real
// receipts reimbursed), 13.2.1/13.2.2/13.2.3 are "forfaitaires" (a flat
// allowance), 13.3 is contributions to further training. 13.1.2 and 13.2.3
// are catch-all "Übrige/Autres" lines with their own free-text "Art/Genre"
// field (certificate_subbox_art on PayrollExpenseType).
export type CertificateSubbox = '13_1_1' | '13_1_2' | '13_2_1' | '13_2_2' | '13_2_3' | '13_3';

export interface PayrollExpenseType {
  id: string;
  organization_id: string;
  label: string;
  unit: PayrollExpenseUnit;
  rate_chf: number | null;
  sort_order: number;
  active: boolean;
  created_at: string;
  certificate_subbox: CertificateSubbox | null;
  certificate_subbox_art: string | null;
  // Same "explicitly reviewed, even if left as Aucune" pattern as
  // PayrollDeductionType.certificate_box_reviewed.
  certificate_subbox_reviewed: boolean;
}

export type CertificateBox = 'box9' | 'box10_1' | 'box10_2' | 'box12' | 'box15';

export interface PayrollDeductionType {
  id: string;
  organization_id: string;
  label: string;
  default_rate_percent: number | null;
  // Employer-side counterpart, org-level default (§7.3/§7.8) — null means
  // "not configured", not "zero"; see buildOptionalDeductionCatalog's own
  // comment for why most of these can't be safely defaulted.
  employer_rate_percent: number | null;
  employer_fixed_amount_chf: number | null;
  sort_order: number;
  active: boolean;
  created_at: string;
  certificate_box: CertificateBox | null;
  // True once an admin has explicitly saved this type's certificate-box
  // choice at least once (including deliberately choosing "Aucune") — kept
  // separate from certificate_box itself so generate-lohnausweis-pdf can
  // tell "reviewed, intentionally not on the certificate" apart from
  // "never configured", both of which store certificate_box: null.
  certificate_box_reviewed: boolean;
}

// Public read-only reference row — the handful of Swiss social-insurance
// figures that genuinely are a single fixed national percentage/amount
// each year (AVS/AI/APG, AC, the LPP coordination deduction & entry
// threshold). LPP's actual contribution rate, LAA/LAAC/IJM premiums and
// source-tax withholding depend on the employer's own pension fund,
// insurer and canton and are never derived from this table.
export interface SwissSocialInsuranceRates {
  year: number;
  avs_ai_apg_employee_percent: number;
  ac_employee_percent: number;
  ac_cap_chf: number;
  ac_solidarity_employee_percent: number;
  lpp_entry_threshold_chf: number;
  lpp_coordination_deduction_chf: number;
  lpp_max_insured_salary_chf: number;
  notes: string | null;
}

export interface PayrollProfileDeduction {
  id: string;
  organization_id: string;
  user_id: string | null;
  ghost_employee_id: string | null;
  deduction_type_id: string;
  rate_percent: number | null;
  fixed_amount_chf: number | null;
  employer_rate_percent: number | null;
  employer_fixed_amount_chf: number | null;
  enabled: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface PayrollTimeEntry {
  id: string;
  organization_id: string;
  project_id: string | null;
  user_id: string;
  entry_date: string;
  hours: number;
  work_type_id: string | null;
  start_time: string | null;
  end_time: string | null;
  note: string | null;
  invoiced_facture_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PayrollExpense {
  id: string;
  organization_id: string;
  project_id: string | null;
  user_id: string;
  expense_date: string;
  expense_type_id: string | null;
  quantity: number | null;
  amount_chf: number;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export type SalaryType = 'hourly' | 'monthly';

export interface PayrollProfile {
  id: string;
  organization_id: string;
  user_id: string | null;
  ghost_employee_id: string | null;
  salary_type: SalaryType;
  hourly_rate_chf: number | null;
  monthly_salary_chf: number | null;
  street: string | null;
  postal_code: string | null;
  locality: string | null;
  notes: string | null;
  avs_number: string | null;
  birth_date: string | null;
  iban: string | null;
  // Deliberately separate from any app login email — set by the payroll
  // manager, used only to reach the employee for the public payslip
  // portal (see /salaire-employe/[token]). Works even for employees with
  // no app account at all (ghost employees) or who never log in.
  personal_email: string | null;
  public_token: string;
  // §7.5 "Soldes horaires" groundwork — all three stay null until the
  // organization sets them: hire_date is real contract data, and while
  // vacation_days_per_year has a legally-fixed minimum (Art. 329a CO), a
  // contract can grant more, so the app only ever suggests that minimum
  // client-side rather than writing it here automatically.
  hire_date: string | null;
  // The employee's situation (« Ajouter un employé » / « Situation &
  // charges »), read by lib/payroll/swissEngine.ts. Optional: absent until
  // migration 20261001100000_payroll_swiss_situation is applied.
  swiss_auto?: boolean;
  nationality?: string | null;
  permit?: 'swiss' | 'C' | 'B' | 'L' | 'G' | 'F' | 'N' | 'S' | 'other' | null;
  marital_status?: 'single' | 'married' | 'registered' | 'divorced' | 'separated' | 'widowed' | null;
  spouse_is_swiss_or_c?: boolean;
  spouse_works?: boolean;
  lives_with_children?: boolean;
  children_under_16?: number;
  children_in_training?: number;
  church_tax?: boolean;
  residence_country?: 'CH' | 'FR' | 'DE' | 'IT' | 'AT' | 'other';
  lpp_insured?: boolean;
  receives_family_allowances?: boolean;
  payroll_overrides?: Record<string, number | boolean | string | null>;
  vacation_days_per_year: number | null;
  weekly_contract_hours: number | null;
  // CHF/heure pour les heures supplémentaires — permet à Fiches de salaire
  // de calculer le montant à partir d'un nombre d'heures plutôt que de le
  // faire taper à la main par le gestionnaire.
  overtime_hourly_rate_chf: number | null;
  // Comment ce salarié reçoit son 13e salaire — null tant que ce n'est pas
  // configuré (aucune automatisation, comportement historique). Voir la
  // migration payroll_treizieme_mode pour la sémantique de chaque valeur.
  treizieme_mode: PayrollTreiziemeMode | null;
  treizieme_mois: number | null;
  updated_by: string | null;
  updated_at: string;
}

export type PayrollTreiziemeMode = 'inclus_taux_horaire' | 'reparti_mensuel' | 'lump_sum_month';

// §7.1 "Rubriques de salaire" — earnings beyond base salary/hours. See
// the schema migration's own comment for the kind/mode split.
export type PayrollWageKind = 'addition' | 'net_adjustment';
export type PayrollWageMode = 'recurring_rate' | 'manual_entry';

export interface PayrollWageType {
  id: string;
  organization_id: string;
  label: string;
  kind: PayrollWageKind;
  mode: PayrollWageMode;
  default_rate_percent: number | null;
  default_fixed_amount_chf: number | null;
  sort_order: number;
  active: boolean;
  created_at: string;
  // Stable machine key for the 5 standard seeded types (e.g. 'heures_sup')
  // — null for anything an org added itself. Lets the app hook automation
  // (like the hours->CHF calculator) to a specific type without matching
  // on its (renameable) label.
  code: string | null;
}

export interface PayrollProfileWageRate {
  id: string;
  organization_id: string;
  user_id: string | null;
  ghost_employee_id: string | null;
  wage_type_id: string;
  rate_percent: number | null;
  fixed_amount_chf: number | null;
  enabled: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface PayrollSlipWageLine {
  id: string;
  organization_id: string;
  user_id: string | null;
  ghost_employee_id: string | null;
  year: number;
  month: number;
  wage_type_id: string;
  amount_chf: number;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

// §7.4 "Absences" — a real employee-facing leave request/record.
export type PayrollAbsenceType =
  | 'vacances'
  | 'maladie'
  | 'accident'
  | 'conge_paye'
  | 'conge_non_paye'
  | 'jour_ferie'
  | 'militaire'
  | 'maternite_paternite'
  | 'autre';
export type PayrollAbsenceStatus = 'demandee' | 'validee' | 'refusee';

export interface PayrollAbsence {
  id: string;
  organization_id: string;
  user_id: string | null;
  ghost_employee_id: string | null;
  absence_type: PayrollAbsenceType;
  start_date: string;
  end_date: string;
  days: number;
  paid: boolean;
  note: string | null;
  status: PayrollAbsenceStatus;
  created_by: string | null;
  created_at: string;
  validated_by: string | null;
  validated_at: string | null;
}

// §7.7 "Correction rétroactive" — immutable audit trail of a posted
// correction (see apply_payroll_correction).
export interface PayrollCorrection {
  id: string;
  organization_id: string;
  user_id: string | null;
  ghost_employee_id: string | null;
  source_slip_id: string;
  source_year: number;
  source_month: number;
  target_year: number;
  target_month: number;
  net_diff_chf: number;
  diff: unknown;
  wage_line_id: string | null;
  applied_by: string | null;
  applied_at: string;
}

// A payroll-only "employee" — no auth account, no organization_members
// row, never logs into the app. Exists purely so a fiduciary/accounting
// use case can track someone's salary and generate their Lohnausweis
// without requiring every payroll-relevant person to be a real app user.
export interface PayrollGhostEmployee {
  id: string;
  organization_id: string;
  full_name: string;
  street: string | null;
  postal_code: string | null;
  locality: string | null;
  active: boolean;
  created_by: string | null;
  created_at: string;
}

// Trésorerie prévisionnelle — un solde de référence saisi à la main (pas de
// connexion bancaire réelle) et des dépenses récurrentes (abonnements,
// assurances...) qui, combinés aux factures/salaires/factures sous-traitants
// déjà en base, donnent une projection de trésorerie sur 90 jours.
export interface CashSnapshot {
  id: string;
  organization_id: string;
  balance_chf: number;
  recorded_at: string;
  created_by: string | null;
}

export type RecurringExpenseFrequency = 'monthly' | 'yearly';

export interface RecurringExpense {
  id: string;
  organization_id: string;
  label: string;
  category: string | null;
  amount_chf: number;
  frequency: RecurringExpenseFrequency;
  next_due_date: string;
  reminder_days_before: number;
  active: boolean;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type TreasuryItemKind = 'facture' | 'salaire' | 'sous-traitant' | 'recurrente';

export interface TreasuryForecastItem {
  kind: TreasuryItemKind;
  label: string;
  amount: number; // positif = entrée, négatif = sortie
  date: string | null; // null = sans échéance connue
  overdue: boolean;
  sourceId: string;
}

export interface TreasuryForecast {
  startingBalance: number;
  startingBalanceRecordedAt: string | null;
  timeline: { date: string; balance: number }[];
  items: TreasuryForecastItem[];
}

// Dépense ponctuelle hors chantier (fournitures, outillage, frais divers) —
// distincte de RecurringExpense (abonnements qui reviennent) et
// ProjectExpense (rattachée à un chantier pour la rentabilité).
export interface Expense {
  id: string;
  organization_id: string;
  label: string;
  category: string | null;
  amount_chf: number;
  expense_date: string;
  notes: string | null;
  vat_rate: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

// Une entrée du journal de notes d'un client — remplace l'ancien champ
// clients.notes unique (qui perdait l'historique à chaque écrasement).
export interface ClientNote {
  id: string;
  organization_id: string;
  client_id: string;
  body: string;
  created_by: string | null;
  created_at: string;
}

// Centre de notifications — une ligne par (destinataire, événement).
// Générées côté DB (triggers + generate_scheduled_notifications() via
// pg_cron, voir la migration notifications.sql) : jamais insérées
// directement par le client, seulement lues/marquées lues/supprimées.
export type NotificationType =
  | 'devis_stale_draft'
  | 'devis_expiring_soon'
  | 'devis_accepted'
  | 'devis_viewed'
  | 'devis_bounced'
  | 'email_bounced'
  | 'email_replied'
  | 'fiduciary_request'
  | 'facture_overdue'
  | 'recurring_expense_due'
  | 'extra_work_accepted'
  | 'feed_message';

export interface Notification {
  id: string;
  organization_id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  source_table: string;
  source_id: string;
  read_at: string | null;
  created_at: string;
}

export interface NotificationPreference {
  id: string;
  organization_id: string;
  user_id: string;
  type: NotificationType;
  in_app_enabled: boolean;
  email_enabled: boolean;
  push_enabled: boolean;
}

export type ModuleVisibility = 'standard' | 'private' | 'experimental';
export type ModuleStatus = 'active' | 'beta' | 'disabled';

export interface OrganizationModule {
  id: string;
  organization_id: string;
  module_id: string;
  enabled: boolean;
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_email: string | null;
  action: string;
  organization_name: string | null;
  module_name: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminOrganizationSummary {
  id: string;
  name: string;
  // Both null for an organization that never completed Stripe Checkout —
  // see admin_list_organizations' left join.
  plan_id: string | null;
  plan_name: string | null;
  subscription_status: string | null;
  trial_ends_at: string | null;
  plan_selected: boolean;
  created_at: string;
  member_count: number;
  owner_email: string | null;
  private_modules_count: number;
  is_internal: boolean;
  internal_label: string | null;
  // Stripe subscription is genuinely 'active' but carries a 100%-off
  // lifetime coupon — real customer, zero real revenue. Kept in sync with
  // the live Stripe check by admin-billing-overview so every screen (not
  // just the Stripe-sourced revenue view) can tell this apart from "Payant".
  is_complimentary: boolean;
  // The org's own address/contact fields (organizations.street etc.) — not
  // the owner's login e-mail above, which stays the identity used for
  // signing in. These exist for CSV export/outreach targeting, so they're
  // pass-through nullable strings, same as they are on the organizations
  // table itself.
  street: string | null;
  postal_code: string | null;
  locality: string | null;
  email: string | null;
  phone: string | null;
  total_count: number;
}

export interface AdminOrgBillingStatus {
  /** Any payment method found on the Stripe customer, of any type. */
  has_payment_method: boolean;
  payment_method_type: string | null;
  /** apple_pay / google_pay / link / … when the card sits in a wallet. */
  payment_method_wallet: string | null;
  /** Where it was found: only 'subscription' and 'customer_default' are charged automatically. */
  payment_method_source: 'subscription' | 'customer_default' | 'attached_not_default' | null;
  payment_method_is_default: boolean;
  payment_methods_count: number;
  card_brand: string | null;
  card_last4: string | null;
  card_exp_month: number | null;
  card_exp_year: number | null;
  subscription_status: string | null;
  cancel_at_period_end: boolean;
  cancel_at: string | null;
  /** Stripe's trial_settings.end_behavior.missing_payment_method: create_invoice | cancel | pause. */
  trial_end_without_payment_method: string | null;
  /** How the Checkout session collected a method: always | if_required (only looked up when no default exists). */
  checkout_payment_method_collection: string | null;
  next_invoice_amount_chf: number | null;
  next_invoice_date: string | null;
  will_be_charged: boolean;
}

export interface AdminRevenuePlanBreakdown {
  plan_id: string;
  plan_name: string;
  active_count: number;
  trialing_count: number;
  mrr_chf: number;
}

export interface AdminRevenuePromoCode {
  code: string;
  org_count: number;
  active_count: number;
  trialing_count: number;
}

export interface AdminComplimentaryAccount {
  id: string;
  name: string;
  code: string;
}

export interface AdminRevenueTimeseriesPoint {
  date: string;
  signups: number;
  revenue_chf: number;
  paying_cumulative: number;
  // Real MRR on that day, reconstructed from every subscription's actual
  // start/cancel dates and price — not sampled/estimated.
  mrr_chf: number;
}

export interface AdminRevenueTransaction {
  id: string;
  customer_name: string;
  number: string | null;
  amount_chf: number;
  fee_chf: number;
  date: string;
}

export interface AdminRevenueOverview {
  mrr_active_chf: number;
  mrr_trialing_chf: number;
  arr_chf: number;
  new_mrr_this_month_chf: number;
  churned_mrr_this_month_chf: number;
  churned_count_this_month: number;
  net_mrr_this_month_chf: number;
  // Real cash collected — Stripe's processing fee (read from each charge's
  // own balance_transaction, not a flat estimate) is already subtracted,
  // so this is what actually lands in the bank account, not the gross
  // invoice amount the customer was billed.
  ca_total_chf: number;
  ca_this_month_chf: number;
  stripe_fees_total_chf: number;
  stripe_fees_this_month_chf: number;
  active_count: number;
  trialing_count: number;
  // Active OR trialing subs Stripe already flagged as cancel_at_period_end
  // — churn that's coming but hasn't happened yet (a trialing one never
  // even converts, so its price was never in mrr_trialing_chf to begin with).
  scheduled_cancellations_count: number;
  // The trialing-only half of the above — not already inside active_count,
  // so it's the piece to add back for an honest "% of everything still
  // alive that's already leaving" denominator (active_count + trialing_count
  // + trialing_cancelling_count).
  trialing_cancelling_count: number;
  complimentary_count: number;
  complimentary_accounts: AdminComplimentaryAccount[];
  by_plan: AdminRevenuePlanBreakdown[];
  promo_codes: AdminRevenuePromoCode[];
  timeseries: AdminRevenueTimeseriesPoint[];
  // Most recent paid invoices (net of Stripe fees), newest first — feeds the
  // Rentabilité screen's transaction ledger alongside manual expenses.
  recent_transactions: AdminRevenueTransaction[];
  // Refunds to real customers, newest first (absent on an older deployment
  // of admin-billing-overview). ca_* figures are already net of them.
  refunds_total_chf?: number;
  refunds_this_month_chf?: number;
  recent_refunds?: AdminRevenueRefund[];
}

export interface AdminRevenueRefund {
  id: string;
  customer_name: string;
  number: string | null;
  amount_chf: number;
  date: string;
  reason: string | null;
}

export interface AdminOrganizationMember {
  user_id: string;
  full_name: string | null;
  email: string;
  role: OrgRole;
  // From auth.users — only moves on a fresh login (password/magic-link/OAuth),
  // never on the silent token refreshes that keep a session alive day to day.
  last_sign_in_at: string | null;
  // From organization_members.last_seen_at (touch_presence() heartbeat,
  // bumped every ~60s while the app is foregrounded) — the real "were they
  // actually using it recently" signal, unlike last_sign_in_at above.
  last_seen_at: string | null;
  created_at: string;
}

export interface AdminOrganizationPrivateModule {
  module_id: string;
  key: string;
  name: string;
  description: string | null;
  visibility: ModuleVisibility;
  status: ModuleStatus;
  enabled: boolean;
}

export interface AdminOrganizationDetail {
  organization: Organization & { plan_name: string };
  members: AdminOrganizationMember[];
  standard_modules: string[];
  private_modules: AdminOrganizationPrivateModule[];
}

// One row of admin_feature_usage_overview() — real usage counted from the
// rows each feature already writes (a devis row IS "used the devis
// feature"), never client-side event tracking. last_30d_count is null for
// the two org-level boolean rows (logo/brand color), which have no natural
// time series.
export interface AdminFeatureUsage {
  feature_key: string;
  label: string;
  category: string;
  total_count: number;
  orgs_using: number;
  orgs_total: number;
  last_30d_count: number | null;
}

// One row of admin_feature_usage_by_org() — the per-organization breakdown
// behind an AdminFeatureUsage row, for the Utilisation screen's "which
// company, how many times" dropdown.
export interface AdminFeatureUsageByOrg {
  feature_key: string;
  organization_id: string;
  organization_name: string;
  use_count: number;
}

// Shape of admin_blog_funnel_overview()'s jsonb result — pageviews (from
// site_pageviews), CTA clicks and lead-magnet emails captured, per blog
// article, over the last 30 days.
export interface AdminBlogFunnelArticle {
  slug: string;
  pageviews_30d: number;
  clicks_30d: number;
  leads_30d: number;
}

export interface AdminBlogFunnelLead {
  email: string;
  source_slug: string | null;
  created_at: string;
}

export interface AdminBlogFunnelOverview {
  leads_total: number;
  leads_7d: number;
  leads_30d: number;
  clicks_total: number;
  clicks_7d: number;
  clicks_30d: number;
  per_article: AdminBlogFunnelArticle[];
  recent_leads: AdminBlogFunnelLead[];
}

export interface AdminTrafficTimeseriesPoint {
  date: string;
  visits: number;
  unique_visitors: number;
  ads_visits: number;
  signups: number;
}

export interface AdminTrafficTopPage {
  path: string;
  visits: number;
}

export interface AdminTrafficSource {
  source: string;
  medium: string | null;
  campaign: string | null;
  visits: number;
  unique_visitors: number;
  gclid_visits: number;
}

export interface AdminTrafficSignupSource {
  source: string;
  campaign: string | null;
  signups: number;
}

export interface AdminSiteTrafficOverview {
  visits_today: number;
  visits_yesterday: number;
  visits_7d: number;
  visits_prev_7d: number;
  visits_30d: number;
  unique_visitors_today: number;
  unique_visitors_yesterday: number;
  unique_visitors_7d: number;
  unique_visitors_prev_7d: number;
  signups_today: number;
  signups_yesterday: number;
  signups_7d: number;
  signups_prev_7d: number;
  ads_visits_today: number;
  ads_visits_7d: number;
  ads_visits_prev_7d: number;
  top_pages: AdminTrafficTopPage[];
  timeseries: AdminTrafficTimeseriesPoint[];
  sources_30d: AdminTrafficSource[];
  signups_by_source_30d: AdminTrafficSignupSource[];
}

export interface AdminModuleSummary {
  id: string;
  key: string;
  name: string;
  description: string | null;
  category: string | null;
  visibility: ModuleVisibility;
  status: ModuleStatus;
  organizations_count: number;
  created_at: string;
}

export type TutorialChapterStatus = 'a_faire' | 'tourne' | 'monte' | 'publie';

export interface AdminTutorialChapter {
  id: string;
  order_index: number;
  feature_area: string;
  title: string;
  talking_points: string;
  status: TutorialChapterStatus;
  youtube_url: string | null;
  site_embed_done: boolean;
  notes: string | null;
  // Shown on the public /aide/videos page once site_embed_done is true —
  // distinct from talking_points, which is the internal recording script.
  public_description: string | null;
  created_at: string;
  updated_at: string;
}

export type SocialPostStatus = 'idee' | 'pret' | 'publie';

export interface AdminSocialPost {
  id: string;
  order_index: number;
  topic: string;
  headline: string;
  subheadline: string;
  instagram_caption: string;
  linkedin_caption: string;
  status: SocialPostStatus;
  notes: string | null;
  scene: SocialScene;
  stat_value: string | null;
  stat_label: string | null;
  badge: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminUserSummary {
  user_id: string;
  email: string;
  full_name: string | null;
  organization_id: string;
  organization_name: string;
  role: OrgRole;
  plan_id: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  total_count: number;
}

export interface AdminDashboardStats {
  organizations_count: number;
  users_count: number;
  active_trials_count: number;
  paid_subscriptions_count: number;
  // subscription_status = 'active' but is_complimentary = true (a 100%-off
  // lifetime grant) — a real account, zero real revenue. Never folded into
  // paid_subscriptions_count above.
  complimentary_count: number;
  // Signed up, never picked a plan, no trial, no Stripe status — same
  // definition as lib/adminStatus.ts's "Inscription incomplète" bucket.
  incomplete_signups_count: number;
  signups_today_count: number;
  organizations_created_today_count: number;
}

export interface PushToken {
  id: string;
  user_id: string;
  token: string;
  platform: 'ios' | 'android';
  created_at: string;
  last_seen_at: string;
}

// Provider-agnostic accounting-software integration model (Bexio is the
// first provider) — see 20260826070000_integrations_phase0.sql,
// 20260826080000_integrations_bexio_oauth.sql. OAuth connect/disconnect is
// implemented (bexio-oauth-start/-callback/-disconnect edge functions);
// contacts/articles/invoice sync is not built yet.
export type IntegrationProvider = 'bexio';
export type IntegrationStatus = 'disconnected' | 'connecting' | 'connected' | 'error' | 'revoked';

export interface Integration {
  id: string;
  organization_id: string;
  provider: IntegrationProvider;
  status: IntegrationStatus;
  external_company_id: string | null;
  external_company_name: string | null;
  last_sync_at: string | null;
  last_successful_sync_at: string | null;
  auto_sync_enabled: boolean;
  last_error: string | null;
  connected_by: string | null;
  needs_reconnect: boolean;
  created_at: string;
  updated_at: string;
}

export interface IntegrationSettings {
  id: string;
  integration_id: string;
  organization_id: string;
  auto_sync_enabled: boolean;
  sync_frequency_minutes: number | null;
  entity_settings: Record<string, unknown>;
  field_mappings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface IntegrationSyncLog {
  id: string;
  integration_id: string;
  organization_id: string;
  entity_type: string | null;
  local_id: string | null;
  external_id: string | null;
  direction: 'push' | 'pull' | null;
  action: 'create' | 'update' | 'delete' | 'skip' | 'error' | null;
  status: 'success' | 'error' | 'retrying';
  error_message: string | null;
  request_id: string | null;
  payload_summary: Record<string, unknown>;
  created_at: string;
}

export type PlatformExpenseCategory = 'hebergement' | 'marketing' | 'outils' | 'domaine_email' | 'juridique_comptable' | 'autre';

export interface AdminPlatformExpense {
  id: string;
  category: PlatformExpenseCategory;
  label: string;
  amount_chf: number;
  expense_date: string;
  recurring: boolean;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}
