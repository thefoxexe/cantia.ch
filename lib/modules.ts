import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth-context';
import type { Plan } from './types';
import { fillsSoumissions } from './trades';

export type ModuleKey = 'documents' | 'photos' | 'devis' | 'metre' | 'metres' | 'gantt' | 'planning' | 'profitability' | 'subcontractors' | 'defects' | 'payroll' | 'treasury' | 'accounting';

interface ModuleDef {
  key: ModuleKey;
  label: string;
  description: string;
}

// Org-wide: gate top-level sections of the main navigation (sidebar,
// dashboard), not tied to any single chantier.
export const ORG_MODULES: ModuleDef[] = [
  { key: 'devis', label: 'Devis', description: 'Création de devis et suivi de statut.' },
  { key: 'planning', label: 'Planning', description: "Qui va sur quel chantier, et quand." },
  { key: 'payroll', label: 'RH & Salaires', description: 'Heures, frais professionnels et fiches de salaire par employé.' },
  { key: 'treasury', label: 'Trésorerie', description: 'Projection de trésorerie sur 90 jours : factures, salaires, sous-traitants, dépenses récurrentes.' },
  { key: 'accounting', label: 'Comptabilité', description: 'Compte de résultat et grand livre générés automatiquement depuis devis, factures, dépenses et salaires.' },
  // Post-calcul: a métré made from the soumission of a chantier, with the
  // quantities really executed and the real costs, compared position by
  // position with what was sold (app/(app)/metres).
  { key: 'metres', label: 'Métrés', description: 'Reprenez la soumission d’un chantier, mettez les quantités exécutées et vos coûts réels : Cantia compare avec ce qui a été vendu et montre le bénéfice par position.' },
];

// The org modules this company can switch on: Métrés works on soumissions,
// so building companies only (like the soumission tools).
export function orgModulesFor(org: { trade: string | null } | null | undefined): ModuleDef[] {
  return ORG_MODULES.filter((m) => m.key !== 'metres' || fillsSoumissions(org));
}

// Per-chantier: shown as a hub inside each chantier, toggled independently
// per project from ses paramètres (voir chantiers/[id]/settings.tsx) and
// choisis à la création du chantier.
export const PROJECT_MODULES: ModuleDef[] = [
  { key: 'documents', label: 'Documents', description: 'Classeur de dossiers et fichiers.' },
  { key: 'photos', label: 'Photos', description: 'Galerie photo filtrable, avec une carte des prises de vue.' },
  { key: 'metre', label: 'Remplir une soumission (bêta)', description: 'Importez la soumission reçue, mettez vos prix et renvoyez le PDF rempli. 1 à l’essai avec Essentiel, 3 par mois avec Équipe, illimité avec Entreprise.' },
  { key: 'gantt', label: 'Planning de chantier', description: 'Phases, tâches, dépendances et avancement (Gantt).' },
  { key: 'subcontractors', label: 'Sous-traitants', description: "Entreprises sous-traitées, interventions et attestations d'assurance." },
  { key: 'profitability', label: 'Rentabilité', description: 'Devisé vs coût réel (matériel + main d’œuvre).' },
  // Off by default: switched on per chantier (settings) or for new ones (Paramètres › Modules).
  { key: 'defects', label: 'Défauts', description: 'Liste des défauts à corriger : photo, responsable, délai et statut.' },
];

// Modules whose availability also depends on the org's plan, beyond the
// per-project toggle.
export const PROJECT_MODULE_PLAN_GATED: Partial<Record<ModuleKey, keyof Plan>> = {
  profitability: 'has_profitability',
  metre: 'has_tenders',
  gantt: 'has_site_schedule',
};

// Site tools: building companies only (lib/trades.ts). Anyone else never
// sees them, not even as a switch.
const BUILDING_ONLY: ModuleKey[] = ['metre', 'gantt'];

// The project modules this company can switch on or off per chantier.
export function projectModulesFor(org: { trade: string | null } | null | undefined): ModuleDef[] {
  return PROJECT_MODULES.filter((m) => !BUILDING_ONLY.includes(m.key) || fillsSoumissions(org));
}

// What a new chantier starts with: the company's choice (sign-up, then
// Paramètres › Modules), else documents and photos, plus the site tools for
// building companies.
export function defaultProjectModules(org: { trade: string | null; default_project_modules?: string[] | null } | null | undefined): string[] {
  const allowed = new Set(projectModulesFor(org).map((m) => m.key as string));
  const base = org?.default_project_modules ?? ['documents', 'photos', ...(fillsSoumissions(org) ? BUILDING_ONLY : [])];
  return base.filter((k) => allowed.has(k));
}

export function isModuleEnabled(enabledModules: string[] | undefined, key: ModuleKey): boolean {
  return (enabledModules ?? []).includes(key);
}

// Separate mechanism from isModuleEnabled() above: these are Super
// Admin-granted modules (private or plan-override), keyed by an arbitrary
// string registered in the `modules` table — not one of the ModuleKey
// constants that ship with every build. Never gate on organization.name or
// any other client-known identity; the grant lives only in
// organization_modules, checked fresh against the current org.
//
// Two-tier: `enabled` is the platform admin making the module AVAILABLE to
// this org; `activated` is the org's own admin actually turning it on for
// their team (see compte/modules.tsx). A module only gates real behavior
// once both are true — being granted access doesn't switch it on by itself.
export async function hasModule(organizationId: string | undefined, moduleKey: string): Promise<boolean> {
  if (!organizationId) return false;
  const { data } = await supabase
    .from('organization_modules')
    .select('enabled, activated, modules!inner(key)')
    .eq('organization_id', organizationId)
    .eq('modules.key', moduleKey)
    .eq('enabled', true)
    .eq('activated', true)
    .maybeSingle();
  return !!data;
}

export interface PrivateModuleGrant {
  key: string;
  name: string;
  description: string | null;
  visibility: string;
  activated: boolean;
}

// Every private module currently made available to the caller's org (by a
// platform admin), for the org's own admin to switch on/off themselves.
export async function listMyPrivateModules(): Promise<PrivateModuleGrant[]> {
  const { data, error } = await supabase.rpc('list_my_private_modules');
  if (error) {
    console.error('[modules] list_my_private_modules failed:', error.message);
    return [];
  }
  return (data ?? []) as PrivateModuleGrant[];
}

export async function toggleModuleActivation(moduleKey: string, activated: boolean): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('toggle_organization_module_activation', { module_key: moduleKey, activated });
  return { error: error?.message ?? null };
}

export function useModule(moduleKey: string): boolean {
  const { organization } = useAuth();
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const orgId = organization?.id;
    if (!orgId) {
      setEnabled(false);
      return;
    }
    hasModule(orgId, moduleKey).then((result) => {
      if (!cancelled) setEnabled(result);
    });
    return () => {
      cancelled = true;
    };
  }, [organization?.id, moduleKey]);

  return enabled;
}
