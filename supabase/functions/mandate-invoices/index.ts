import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  buildMandateInvoice,
  periodRange,
  previousPeriod,
  visitDays,
  type BillingLocale,
  type MandateSettings,
  type PlanningRow,
} from '../../../lib/mandates/billing.ts';
import { occurrencesInRange } from '../../../lib/planning/recurrence.ts';

// Mandats réguliers (migration 20261215200000): prepares one draft facture
// per mandate (chantier with billing_mode set) for a month, from the visits
// planned on that chantier. Never sends anything: the finance members get a
// notification and check each draft before sending it.
//
// Two callers:
// - pg_cron on the 1st of each month (X-Dispatch-Secret): every company,
//   previous month;
// - the app (« Préparer les factures des mandats »), with the user's JWT:
//   only that user's company, which they must be allowed to invoice for,
//   and the month they chose.
// Idempotent: a mandate that already has a facture for the month is skipped
// (unique index on factures(project_id, billing_period)).

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const DISPATCH_SECRET = Deno.env.get('DISPATCH_SECRET');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

const NOTIF = {
  fr: {
    title: (n: number) => (n > 1 ? `${n} factures de mandats à vérifier` : 'Une facture de mandat à vérifier'),
    body: (month: string) => `Les brouillons de ${month} sont prêts. Vérifiez-les avant de les envoyer.`,
  },
  de: {
    title: (n: number) => (n > 1 ? `${n} Mandatsrechnungen zu prüfen` : 'Eine Mandatsrechnung zu prüfen'),
    body: (month: string) => `Die Entwürfe für ${month} sind bereit. Bitte vor dem Versand prüfen.`,
  },
  it: {
    title: (n: number) => (n > 1 ? `${n} fatture di mandato da verificare` : 'Una fattura di mandato da verificare'),
    body: (month: string) => `Le bozze di ${month} sono pronte. Verificatele prima dell'invio.`,
  },
};

const MONTHS: Record<BillingLocale, string[]> = {
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
};

function localeOf(raw: unknown): BillingLocale {
  return raw === 'de' || raw === 'it' ? raw : 'fr';
}

function vatRate(org: { vat_liable?: boolean | null; ide_number?: string | null; default_vat_rate?: number | null }): number {
  const ide = org.ide_number ?? '';
  const valid = /CHE/i.test(ide) && ide.replace(/\D/g, '').length === 9;
  return org.vat_liable && valid ? Number(org.default_vat_rate ?? 8.1) : 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  let body: { organization_id?: string; period?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const fromCron = !!DISPATCH_SECRET && req.headers.get('x-dispatch-secret') === DISPATCH_SECRET;
  let onlyOrg: string | null = null;
  if (!fromCron) {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: auth } = await admin.auth.getUser(token);
    if (!auth?.user) return json({ error: 'unauthorized' }, 401);
    if (!body.organization_id) return json({ error: 'organization_id required' }, 400);
    const { data: members } = await admin.rpc('finance_member_user_ids', { org_id: body.organization_id });
    const ids = ((members ?? []) as unknown[]).filter((id): id is string => typeof id === 'string');
    if (!ids.includes(auth.user.id)) return json({ error: 'forbidden' }, 403);
    onlyOrg = body.organization_id;
  }

  const period = body.period && /^\d{4}-(0[1-9]|1[0-2])$/.test(body.period) ? body.period : previousPeriod();
  const { start, end } = periodRange(period);

  let projectsQuery = admin
    .from('projects')
    .select('id, organization_id, name, client_id, client_name, address, contact_email, billing_mode, billing_rate, billing_label, billing_note, billing_hours_per_visit')
    .not('billing_mode', 'is', null)
    .eq('status', 'active');
  if (onlyOrg) projectsQuery = projectsQuery.eq('organization_id', onlyOrg);
  const { data: projects, error: projectsError } = await projectsQuery;
  if (projectsError) return json({ error: projectsError.message }, 500);

  const created: { organization_id: string; facture_id: string; project_id: string }[] = [];
  const skipped: { project_id: string; reason: string }[] = [];
  const orgCache = new Map<string, any>();

  for (const project of projects ?? []) {
    const { data: existing } = await admin
      .from('factures')
      .select('id')
      .eq('project_id', project.id)
      .eq('billing_period', period)
      .maybeSingle();
    if (existing) {
      skipped.push({ project_id: project.id, reason: 'already_prepared' });
      continue;
    }

    if (!orgCache.has(project.organization_id)) {
      const { data: org } = await admin
        .from('organizations')
        .select('id, locale, vat_liable, ide_number, default_vat_rate')
        .eq('id', project.organization_id)
        .single();
      orgCache.set(project.organization_id, org);
    }
    const org = orgCache.get(project.organization_id);
    if (!org) continue;
    const locale = localeOf(org.locale);

    // Events of this chantier that can touch the month: single events in
    // range, plus every series that started before the end of the month.
    const { data: rows } = await admin
      .from('planning_assignments')
      .select('starts_on, ends_on, start_time, end_time, recurrence, recurrence_exdates')
      .eq('project_id', project.id)
      .lte('starts_on', end)
      .or(`recurrence.not.is.null,ends_on.gte.${start}`);

    const settings: MandateSettings = {
      mode: project.billing_mode,
      rate: Number(project.billing_rate ?? 0),
      label: project.billing_label,
      note: project.billing_note,
      hoursPerVisit: project.billing_hours_per_visit != null ? Number(project.billing_hours_per_visit) : null,
    };
    const days = visitDays((rows ?? []) as PlanningRow[], period, occurrencesInRange as any, settings.hoursPerVisit);
    if (days.length === 0 && settings.mode !== 'monthly') {
      skipped.push({ project_id: project.id, reason: 'no_visit' });
      continue;
    }
    const invoice = buildMandateInvoice(settings, days, period, locale);

    let client: any = null;
    if (project.client_id) {
      const { data } = await admin.from('clients').select('id, name, email, address').eq('id', project.client_id).maybeSingle();
      client = data;
    }
    const clientName = client?.name || project.client_name || project.name;

    const { data: facture, error: insertError } = await admin
      .from('factures')
      .insert({
        organization_id: project.organization_id,
        project_id: project.id,
        client_id: client?.id ?? null,
        client_name: clientName,
        client_address: client?.address || project.address || null,
        client_email: client?.email || project.contact_email || null,
        notes: invoice.notes,
        vat_rate: vatRate(org),
        locale,
        billing_period: period,
      })
      .select('id')
      .single();
    if (insertError || !facture) {
      // 23505: prepared in parallel by another run; anything else is reported.
      skipped.push({ project_id: project.id, reason: insertError?.code === '23505' ? 'already_prepared' : insertError?.message ?? 'insert_failed' });
      continue;
    }
    const { error: itemsError } = await admin.from('facture_items').insert(
      invoice.lines.map((line, i) => ({ facture_id: facture.id, ...line, sort_order: i })),
    );
    if (itemsError) {
      await admin.from('factures').delete().eq('id', facture.id);
      skipped.push({ project_id: project.id, reason: itemsError.message });
      continue;
    }
    created.push({ organization_id: project.organization_id, facture_id: facture.id, project_id: project.id });
  }

  // One notification per company and finance member.
  const byOrg = new Map<string, string[]>();
  for (const c of created) byOrg.set(c.organization_id, [...(byOrg.get(c.organization_id) ?? []), c.facture_id]);
  for (const [organizationId, factureIds] of byOrg) {
    const locale = localeOf(orgCache.get(organizationId)?.locale);
    const [y, m] = period.split('-').map(Number);
    const month = `${MONTHS[locale][m - 1]} ${y}`;
    const { data: members } = await admin.rpc('finance_member_user_ids', { org_id: organizationId });
    const userIds = ((members ?? []) as unknown[]).filter((id): id is string => typeof id === 'string');
    if (!userIds.length) continue;
    await admin.from('notifications').insert(
      userIds.map((userId) => ({
        organization_id: organizationId,
        user_id: userId,
        type: 'mandate_invoices_ready',
        title: NOTIF[locale].title(factureIds.length),
        body: NOTIF[locale].body(month),
        link: factureIds.length === 1 ? `/(app)/devis/factures/${factureIds[0]}` : '/(app)/devis/factures',
        source_table: 'factures',
        source_id: factureIds[0],
      })),
    );
  }

  return json({ period, created: created.length, factures: created.map((c) => c.facture_id), skipped });
});
