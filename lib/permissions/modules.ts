import { getAppLocale } from '../translations';
import type { OrganizationRole } from '../types';

// What a role opens, module by module, with three levels: none, view
// (reads without changing anything) and manage. The database enforces the
// same (migration 20261209190000_roles_levels_and_locks.sql): org_module_level()
// must stay in step with levelsOf() and DEFAULT_MEMBER_LEVELS below.

export type Level = 'none' | 'view' | 'manage';
export type PermModule =
  | 'projects'
  | 'metre'
  | 'survey'
  | 'planning'
  | 'documents'
  | 'subcontractors'
  | 'sales'
  | 'finances'
  | 'payroll'
  | 'accounting';
export type Domain = 'sites' | 'sales' | 'money' | 'accounting';
export type Levels = Record<PermModule, Level>;

type L = { fr: string; de: string; it: string };

export interface ModuleInfo {
  key: PermModule;
  domain: Domain;
  // Levels offered for this module, in order.
  levels: Level[];
  // Can be locked behind the identity check (Sécurité page).
  lockable: boolean;
  name: L;
  // One sentence per level: what the person can do.
  does: Partial<Record<Level, L>>;
}

export const DOMAINS: { key: Domain; name: L }[] = [
  { key: 'sites', name: { fr: 'Chantiers', de: 'Baustellen', it: 'Cantieri' } },
  { key: 'sales', name: { fr: 'Ventes', de: 'Verkauf', it: 'Vendite' } },
  { key: 'money', name: { fr: 'Argent', de: 'Geld', it: 'Denaro' } },
  { key: 'accounting', name: { fr: 'Comptabilité', de: 'Buchhaltung', it: 'Contabilità' } },
];

const NONE_TEXT: L = { fr: 'N’apparaît pas dans son menu.', de: 'Erscheint nicht im Menü.', it: 'Non compare nel menu.' };

export const MODULES: ModuleInfo[] = [
  {
    key: 'projects',
    domain: 'sites',
    levels: ['view', 'manage'],
    lockable: false,
    name: { fr: 'Chantiers', de: 'Baustellen', it: 'Cantieri' },
    does: {
      view: { fr: 'Travaille sur les chantiers auxquels il est affecté.', de: 'Arbeitet auf den Baustellen, denen die Person zugeteilt ist.', it: 'Lavora sui cantieri a cui è assegnato.' },
      manage: { fr: 'Crée, modifie et supprime des chantiers.', de: 'Erstellt, ändert und löscht Baustellen.', it: 'Crea, modifica ed elimina cantieri.' },
    },
  },
  {
    key: 'planning',
    domain: 'sites',
    levels: ['none', 'view', 'manage'],
    lockable: false,
    name: { fr: 'Planning', de: 'Planung', it: 'Pianificazione' },
    does: {
      view: { fr: 'Voit qui va où et quand, sans rien déplacer.', de: 'Sieht, wer wann wohin geht, ohne etwas zu verschieben.', it: 'Vede chi va dove e quando, senza spostare nulla.' },
      manage: { fr: 'Planifie les équipes et les interventions.', de: 'Plant Teams und Einsätze.', it: 'Pianifica squadre e interventi.' },
    },
  },
  {
    key: 'documents',
    domain: 'sites',
    levels: ['none', 'view', 'manage'],
    lockable: false,
    name: { fr: 'Documents et plans', de: 'Dokumente und Pläne', it: 'Documenti e piani' },
    does: {
      view: { fr: 'Ouvre les documents et les plans des chantiers.', de: 'Öffnet Dokumente und Pläne der Baustellen.', it: 'Apre documenti e piani dei cantieri.' },
      manage: { fr: 'Ajoute, classe et supprime documents et plans.', de: 'Fügt Dokumente und Pläne hinzu, ordnet und löscht sie.', it: 'Aggiunge, ordina ed elimina documenti e piani.' },
    },
  },
  {
    key: 'metre',
    domain: 'sites',
    levels: ['none', 'view', 'manage'],
    lockable: false,
    name: { fr: 'Métrés et soumissions', de: 'Ausmasse und Submissionen', it: 'Computi e capitolati' },
    does: {
      view: { fr: 'Consulte les quantités et les soumissions.', de: 'Sieht Mengen und Submissionen ein.', it: 'Consulta quantità e capitolati.' },
      manage: { fr: 'Saisit les quantités et remplit les soumissions.', de: 'Erfasst Mengen und füllt Submissionen aus.', it: 'Inserisce quantità e compila i capitolati.' },
    },
  },
  {
    key: 'survey',
    domain: 'sites',
    levels: ['none', 'view', 'manage'],
    lockable: false,
    name: { fr: 'Relevés', de: 'Aufnahmen', it: 'Rilievi' },
    does: {
      view: { fr: 'Consulte les relevés du chantier.', de: 'Sieht die Aufnahmen der Baustelle ein.', it: 'Consulta i rilievi del cantiere.' },
      manage: { fr: 'Prend et corrige les relevés.', de: 'Erstellt und korrigiert Aufnahmen.', it: 'Esegue e corregge i rilievi.' },
    },
  },
  {
    key: 'subcontractors',
    domain: 'sites',
    levels: ['none', 'view', 'manage'],
    lockable: true,
    name: { fr: 'Sous-traitants', de: 'Subunternehmer', it: 'Subappaltatori' },
    does: {
      view: { fr: 'Consulte les sous-traitants et leurs interventions.', de: 'Sieht Subunternehmer und ihre Einsätze ein.', it: 'Consulta subappaltatori e interventi.' },
      manage: { fr: 'Ajoute des sous-traitants et enregistre leurs factures.', de: 'Erfasst Subunternehmer und ihre Rechnungen.', it: 'Aggiunge subappaltatori e registra le loro fatture.' },
    },
  },
  {
    key: 'sales',
    domain: 'sales',
    levels: ['none', 'view', 'manage'],
    lockable: true,
    name: { fr: 'Devis et factures', de: 'Offerten und Rechnungen', it: 'Preventivi e fatture' },
    does: {
      view: { fr: 'Consulte clients, devis et factures sans les modifier.', de: 'Sieht Kunden, Offerten und Rechnungen ein, ohne sie zu ändern.', it: 'Consulta clienti, preventivi e fatture senza modificarli.' },
      manage: { fr: 'Crée et envoie devis et factures, gère les clients.', de: 'Erstellt und versendet Offerten und Rechnungen, verwaltet Kunden.', it: 'Crea e invia preventivi e fatture, gestisce i clienti.' },
    },
  },
  {
    key: 'finances',
    domain: 'money',
    levels: ['none', 'view', 'manage'],
    lockable: true,
    name: { fr: 'Trésorerie et dépenses', de: 'Liquidität und Ausgaben', it: 'Tesoreria e spese' },
    does: {
      view: { fr: 'Voit la trésorerie, les comptes et les dépenses.', de: 'Sieht Liquidität, Konten und Ausgaben.', it: 'Vede tesoreria, conti e spese.' },
      manage: { fr: 'Saisit les dépenses et importe les relevés bancaires.', de: 'Erfasst Ausgaben und importiert Kontoauszüge.', it: 'Registra le spese e importa gli estratti conto.' },
    },
  },
  {
    key: 'payroll',
    domain: 'money',
    levels: ['none', 'view', 'manage'],
    lockable: true,
    name: { fr: 'Salaires', de: 'Löhne', it: 'Salari' },
    does: {
      view: { fr: 'Consulte les fiches de salaire de l’équipe.', de: 'Sieht die Lohnabrechnungen des Teams ein.', it: 'Consulta le buste paga della squadra.' },
      manage: { fr: 'Calcule, valide et paie les salaires.', de: 'Berechnet, gibt frei und zahlt die Löhne.', it: 'Calcola, valida e paga i salari.' },
    },
  },
  {
    key: 'accounting',
    domain: 'accounting',
    levels: ['none', 'view', 'manage'],
    lockable: true,
    name: { fr: 'Comptabilité et TVA', de: 'Buchhaltung und MWST', it: 'Contabilità e IVA' },
    does: {
      view: { fr: 'Consulte le grand livre, le bilan et la TVA.', de: 'Sieht Hauptbuch, Bilanz und MWST ein.', it: 'Consulta libro mastro, bilancio e IVA.' },
      manage: { fr: 'Passe les écritures, boucle les périodes et la TVA.', de: 'Bucht, schliesst Perioden und die MWST ab.', it: 'Registra, chiude i periodi e l’IVA.' },
    },
  },
];

export const LEVEL_NAMES: Record<Level, L> = {
  none: { fr: 'Aucun', de: 'Kein', it: 'Nessuno' },
  view: { fr: 'Voir', de: 'Ansehen', it: 'Vedere' },
  manage: { fr: 'Gérer', de: 'Verwalten', it: 'Gestire' },
};

export function tr(l: L): string {
  const loc = getAppLocale();
  return loc === 'de' ? l.de : loc === 'it' ? l.it : l.fr;
}

export function moduleInfo(key: PermModule): ModuleInfo {
  return MODULES.find((m) => m.key === key)!;
}

export function levelText(key: PermModule, level: Level): string {
  if (level === 'none') return tr(NONE_TEXT);
  return tr(moduleInfo(key).does[level] ?? NONE_TEXT);
}

// Plain member without a custom role: on the sites, no money.
export const DEFAULT_MEMBER_LEVELS: Levels = {
  projects: 'view',
  metre: 'manage',
  survey: 'manage',
  planning: 'manage',
  documents: 'manage',
  subcontractors: 'manage',
  sales: 'none',
  finances: 'none',
  payroll: 'none',
  accounting: 'none',
};

export const FULL_LEVELS: Levels = Object.fromEntries(MODULES.map((m) => [m.key, 'manage'])) as Levels;

type RoleRow = Pick<
  OrganizationRole,
  | 'can_view_finances'
  | 'can_manage_devis'
  | 'can_view_metre'
  | 'can_view_planning'
  | 'can_view_documents'
  | 'can_view_subcontractors'
  | 'can_create_projects'
  | 'can_manage_payroll'
> & {
  levels?: Partial<Record<string, string>> | null;
  can_view_survey?: boolean | null;
  can_view_accounting?: boolean | null;
  can_manage_accounting_drafts?: boolean | null;
  can_post_accounting_entries?: boolean | null;
};

const isLevel = (v: unknown): v is Level => v === 'none' || v === 'view' || v === 'manage';

// The levels of a saved role. A role saved before levels existed reads its
// flags as "manage" (what they allowed until then).
export function levelsOf(role: RoleRow | null | undefined): Levels {
  if (!role) return { ...DEFAULT_MEMBER_LEVELS };
  const on = (b: boolean | null | undefined): Level => (b ? 'manage' : 'none');
  const legacy: Levels = {
    projects: role.can_create_projects ? 'manage' : 'view',
    metre: on(role.can_view_metre),
    survey: on(role.can_view_survey),
    planning: on(role.can_view_planning),
    documents: on(role.can_view_documents),
    subcontractors: on(role.can_view_subcontractors),
    sales: on(role.can_manage_devis || role.can_view_finances),
    finances: on(role.can_view_finances),
    payroll: on(role.can_manage_payroll),
    accounting:
      role.can_manage_accounting_drafts || role.can_post_accounting_entries ? 'manage' : role.can_view_accounting ? 'view' : 'none',
  };
  const saved = role.levels ?? {};
  const out = { ...legacy };
  for (const m of MODULES) {
    const v = saved[m.key];
    if (isLevel(v) && m.levels.includes(v)) out[m.key] = v;
  }
  return out;
}

// Seeing the treasury includes seeing quotes and invoices (the database
// opens them to finance people): "none" is not offered for sales then.
export function normalizeLevels(levels: Levels): Levels {
  const out = { ...levels };
  if (out.finances !== 'none' && out.sales === 'none') out.sales = 'view';
  return out;
}

// The flags every read policy relies on, from the levels.
export function flagsFromLevels(levels: Levels) {
  const open = (l: Level) => l !== 'none';
  const accountingManage = levels.accounting === 'manage';
  return {
    levels,
    can_view_finances: open(levels.finances),
    can_manage_devis: open(levels.sales),
    can_view_metre: open(levels.metre),
    can_view_survey: open(levels.survey),
    can_view_planning: open(levels.planning),
    can_view_documents: open(levels.documents),
    can_view_subcontractors: open(levels.subcontractors),
    can_create_projects: levels.projects === 'manage',
    can_manage_payroll: open(levels.payroll),
    can_view_accounting: open(levels.accounting),
    can_manage_accounting_drafts: accountingManage,
    can_post_accounting_entries: accountingManage,
    can_reverse_accounting_entries: accountingManage,
    can_manage_chart_of_accounts: accountingManage,
    can_close_fiscal_year: accountingManage,
    can_import_bank_statements: accountingManage || levels.finances === 'manage',
    can_validate_bank_reconciliations: accountingManage,
    can_generate_payments: accountingManage,
  };
}

// Which company module (organizations.enabled_modules) a permission module
// belongs to, for the modules the company switched off.
export const COMPANY_MODULE: Partial<Record<PermModule, string>> = {
  planning: 'planning',
  sales: 'devis',
  finances: 'treasury',
  payroll: 'payroll',
  accounting: 'accounting',
  metre: 'metres',
};

// The module a screen belongs to, for the locks.
export function lockedModuleOfPath(pathname: string): PermModule | null {
  if (pathname.startsWith('/devis') || pathname.startsWith('/clients')) return 'sales';
  if (pathname.startsWith('/tresorerie') || pathname.startsWith('/depenses')) return 'finances';
  if (/^\/rh\/(salaires|fiches-salaire|declarations|corrections)/.test(pathname)) return 'payroll';
  if (pathname.startsWith('/compta')) return 'accounting';
  if (pathname.startsWith('/sous-traitants')) return 'subcontractors';
  return null;
}
