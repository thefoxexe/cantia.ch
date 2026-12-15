import { createClient } from 'npm:@supabase/supabase-js@2';

// Subscription e-mails to the owner of an organization. Internal only
// (dispatch secret). Body: { kind, organization_id, ... }
//   welcome         a subscription starts (trial included); once per organization
//   cancel_scheduled a cancellation is scheduled; once per end date
//   plan_changed    the plan changes; once per Stripe event
//   limit_scan      daily cron: members or storage at 90 % of the plan; once
//                   per resource and plan
// Every send is claimed first in billing_email_log (unique key), so a
// redelivered webhook or a second run never sends twice.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const APP_URL = 'https://app.cantia.ch';
const DISPATCH_SECRET = Deno.env.get('DISPATCH_SECRET');
const LIMIT_RATIO = 0.9;

type Locale = 'fr' | 'de' | 'it';
type Admin = ReturnType<typeof createClient>;
type L = Record<Locale, string>;

function resolveLocale(org: { locale?: string | null }): Locale {
  return org?.locale === 'de' ? 'de' : org?.locale === 'it' ? 'it' : 'fr';
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fill(text: string, vars: Record<string, string> = {}): string {
  let out = text;
  for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(v);
  return out;
}

const INTL: Record<Locale, string> = { fr: 'fr-CH', de: 'de-CH', it: 'it-CH' };

function formatDate(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleDateString(INTL[locale], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Zurich' });
}

function formatChf(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

const COMMON = {
  helpTitle: { fr: 'Besoin d’aide ?', de: 'Brauchen Sie Hilfe?', it: 'Ha bisogno di aiuto?' } as L,
  helpBody: {
    fr: 'Répondez simplement à ce message, nous vous aidons volontiers.',
    de: 'Antworten Sie einfach auf diese Nachricht, wir helfen Ihnen gerne.',
    it: 'Risponda semplicemente a questo messaggio, la aiutiamo volentieri.',
  } as L,
  signature: { fr: 'L’équipe Cantia', de: 'Das Cantia-Team', it: 'Il team Cantia' } as L,
  footerTagline: {
    fr: 'Cantia · Logiciel de gestion suisse',
    de: 'Cantia · Schweizer Verwaltungssoftware',
    it: 'Cantia · Software gestionale svizzero',
  } as L,
  perMonth: { fr: 'CHF {price} par mois', de: 'CHF {price} pro Monat', it: 'CHF {price} al mese' } as L,
  perYear: { fr: 'CHF {price} par an', de: 'CHF {price} pro Jahr', it: 'CHF {price} all’anno' } as L,
};

const WELCOME = {
  subject: { fr: 'Bienvenue sur Cantia', de: 'Willkommen bei Cantia', it: 'Benvenuto su Cantia' } as L,
  eyebrow: { fr: 'Bienvenue', de: 'Willkommen', it: 'Benvenuto' } as L,
  title: { fr: 'Votre espace Cantia est prêt', de: 'Ihr Cantia-Konto ist bereit', it: 'Il suo spazio Cantia è pronto' } as L,
  intro: {
    fr: 'Merci d’avoir choisi Cantia pour {org}. Votre formule {plan} est active.',
    de: 'Danke, dass Sie Cantia für {org} gewählt haben. Ihr Abo {plan} ist aktiv.',
    it: 'Grazie di aver scelto Cantia per {org}. Il suo piano {plan} è attivo.',
  } as L,
  trial: {
    fr: 'Votre essai gratuit dure jusqu’au {date}. Le premier prélèvement aura lieu ce jour-là. Vous pouvez résilier avant cette date sans rien payer.',
    de: 'Ihre kostenlose Testphase läuft bis zum {date}. Die erste Abbuchung erfolgt an diesem Tag. Sie können vorher kündigen, ohne etwas zu bezahlen.',
    it: 'La sua prova gratuita dura fino al {date}. Il primo addebito avverrà quel giorno. Può disdire prima di questa data senza pagare nulla.',
  } as L,
  stepsTitle: { fr: 'Pour bien démarrer', de: 'Für einen guten Start', it: 'Per iniziare bene' } as L,
  step1: {
    fr: 'Ajoutez votre logo et vos coordonnées dans les Paramètres : ils apparaissent sur vos devis et factures.',
    de: 'Hinterlegen Sie Logo und Kontaktdaten in den Einstellungen: Sie erscheinen auf Ihren Offerten und Rechnungen.',
    it: 'Aggiunga logo e dati di contatto nelle Impostazioni: compaiono su preventivi e fatture.',
  } as L,
  step2: {
    fr: 'Créez votre premier devis et envoyez-le par e-mail depuis Cantia.',
    de: 'Erstellen Sie Ihre erste Offerte und senden Sie sie direkt aus Cantia per E-Mail.',
    it: 'Crei il suo primo preventivo e lo invii via e-mail direttamente da Cantia.',
  } as L,
  step3: {
    fr: 'Invitez votre équipe et choisissez ce que chacun peut voir.',
    de: 'Laden Sie Ihr Team ein und legen Sie fest, was jede Person sehen darf.',
    it: 'Inviti il suo team e scelga cosa può vedere ciascuno.',
  } as L,
  cta: { fr: 'Ouvrir Cantia', de: 'Cantia öffnen', it: 'Aprire Cantia' } as L,
};

const CANCEL = {
  subject: {
    fr: 'Votre résiliation de Cantia est enregistrée',
    de: 'Ihre Kündigung von Cantia ist erfasst',
    it: 'La sua disdetta di Cantia è registrata',
  } as L,
  eyebrow: { fr: 'Abonnement', de: 'Abonnement', it: 'Abbonamento' } as L,
  title: { fr: 'Résiliation enregistrée', de: 'Kündigung erfasst', it: 'Disdetta registrata' } as L,
  intro: {
    fr: 'La résiliation de l’abonnement Cantia de {org} est bien enregistrée. Vous et votre équipe gardez l’accès complet jusqu’au {date}. Aucun autre prélèvement ne sera fait.',
    de: 'Die Kündigung des Cantia-Abonnements von {org} ist erfasst. Sie und Ihr Team behalten den vollen Zugriff bis zum {date}. Es erfolgt keine weitere Abbuchung.',
    it: 'La disdetta dell’abbonamento Cantia di {org} è registrata. Lei e il suo team mantenete l’accesso completo fino al {date}. Non verrà effettuato nessun altro addebito.',
  } as L,
  after: {
    fr: 'Après cette date, l’accès à Cantia s’arrête pour toute l’équipe.',
    de: 'Nach diesem Datum endet der Zugriff auf Cantia für das ganze Team.',
    it: 'Dopo questa data l’accesso a Cantia termina per tutto il team.',
  } as L,
  undo: {
    fr: 'Vous avez changé d’avis ? Vous pouvez annuler la résiliation à tout moment avant cette date : Paramètres, Abonnement, puis « Annuler la résiliation ».',
    de: 'Sie haben es sich anders überlegt? Sie können die Kündigung bis zu diesem Datum jederzeit widerrufen: Einstellungen, Abonnement, dann « Kündigung zurückziehen ».',
    it: 'Ha cambiato idea? Può annullare la disdetta in qualsiasi momento prima di questa data: Impostazioni, Abbonamento, poi « Annulla la disdetta ».',
  } as L,
  // Only when the cancellation happens during the trial.
  askWhy: {
    fr: 'Une question rapide, si vous avez une minute : qu’est-ce qui n’a pas convenu pendant l’essai ? Répondez simplement à cet e-mail, même en une phrase. Nous lisons tout, et c’est ce qui nous fait avancer.',
    de: 'Eine kurze Frage, falls Sie eine Minute haben: Was hat während der Testphase nicht gepasst? Antworten Sie einfach auf diese E-Mail, auch mit einem Satz. Wir lesen alles, und genau das bringt uns weiter.',
    it: 'Una domanda veloce, se ha un minuto: che cosa non l’ha convinta durante la prova? Risponda semplicemente a questa e-mail, anche con una frase. Leggiamo tutto, ed è ciò che ci fa migliorare.',
  } as L,
  cta: { fr: 'Gérer mon abonnement', de: 'Abo verwalten', it: 'Gestire l’abbonamento' } as L,
};

const PLAN = {
  subject: { fr: 'Votre formule Cantia a changé', de: 'Ihr Cantia-Abo wurde geändert', it: 'Il suo piano Cantia è cambiato' } as L,
  eyebrow: { fr: 'Abonnement', de: 'Abonnement', it: 'Abbonamento' } as L,
  title: { fr: 'Nouvelle formule : {plan}', de: 'Neues Abo: {plan}', it: 'Nuovo piano: {plan}' } as L,
  intro: {
    fr: 'La formule de {org} passe de {from} à {plan}. Le changement est effectif tout de suite.',
    de: 'Das Abo von {org} wechselt von {from} zu {plan}. Die Änderung gilt ab sofort.',
    it: 'Il piano di {org} passa da {from} a {plan}. La modifica è effettiva subito.',
  } as L,
  price: { fr: 'Nouveau tarif : {price}.', de: 'Neuer Preis: {price}.', it: 'Nuovo prezzo: {price}.' } as L,
  prorata: {
    fr: 'La différence pour la période en cours est calculée au prorata et apparaît sur votre prochaine facture.',
    de: 'Die Differenz für die laufende Periode wird anteilig berechnet und erscheint auf Ihrer nächsten Rechnung.',
    it: 'La differenza per il periodo in corso è calcolata pro rata e compare sulla prossima fattura.',
  } as L,
  cta: { fr: 'Voir mon abonnement', de: 'Abo ansehen', it: 'Vedere l’abbonamento' } as L,
};

const LIMIT = {
  subjectMembers: {
    fr: 'Votre équipe approche de la limite de votre formule',
    de: 'Ihr Team erreicht bald die Grenze Ihres Abos',
    it: 'Il suo team si avvicina al limite del piano',
  } as L,
  subjectStorage: {
    fr: 'Votre espace de stockage Cantia est presque plein',
    de: 'Ihr Cantia-Speicher ist fast voll',
    it: 'Il suo spazio di archiviazione Cantia è quasi pieno',
  } as L,
  eyebrow: { fr: 'Utilisation', de: 'Nutzung', it: 'Utilizzo' } as L,
  titleMembers: { fr: 'Votre équipe est presque complète', de: 'Ihr Team ist fast vollständig', it: 'Il suo team è quasi completo' } as L,
  titleStorage: { fr: 'Stockage presque plein', de: 'Speicher fast voll', it: 'Archiviazione quasi piena' } as L,
  introMembers: {
    fr: '{org} compte {used} membres sur {max} inclus dans la formule {plan}.',
    de: '{org} hat {used} von {max} Mitgliedern, die im Abo {plan} enthalten sind.',
    it: '{org} conta {used} membri sui {max} inclusi nel piano {plan}.',
  } as L,
  introStorage: {
    fr: '{org} utilise {used} sur les {max} de stockage inclus dans la formule {plan}.',
    de: '{org} nutzt {used} von {max} Speicher, die im Abo {plan} enthalten sind.',
    it: '{org} utilizza {used} dei {max} di archiviazione inclusi nel piano {plan}.',
  } as L,
  adviceMembers: {
    fr: 'Pour inviter d’autres personnes, passez à une formule supérieure depuis Paramètres, Abonnement. Le changement est immédiat.',
    de: 'Um weitere Personen einzuladen, wechseln Sie unter Einstellungen, Abonnement auf ein höheres Abo. Die Änderung gilt sofort.',
    it: 'Per invitare altre persone, passi a un piano superiore da Impostazioni, Abbonamento. La modifica è immediata.',
  } as L,
  adviceStorage: {
    fr: 'Pour continuer à ajouter des fichiers, supprimez ceux dont vous n’avez plus besoin ou passez à une formule supérieure depuis Paramètres, Abonnement.',
    de: 'Um weiter Dateien hinzuzufügen, löschen Sie nicht mehr benötigte Dateien oder wechseln Sie unter Einstellungen, Abonnement auf ein höheres Abo.',
    it: 'Per continuare ad aggiungere file, elimini quelli che non servono più o passi a un piano superiore da Impostazioni, Abbonamento.',
  } as L,
  cta: { fr: 'Voir les formules', de: 'Abos ansehen', it: 'Vedere i piani' } as L,
};

function shell(bodyHtml: string, locale: Locale): string {
  const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  return `
    <div style="background: #F7F1E6; padding: 40px 20px; font-family: ${font};">
      <div style="max-width: 480px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #E6D8C2; overflow: hidden;">
        <div style="padding: 24px 32px; background: #16120E;" bgcolor="#16120E">
          <img src="https://krijilwxhdlzflvnvrtl.supabase.co/storage/v1/object/public/brand/email/logo-on-dark-v1.png" width="170" height="32" alt="Cantia" style="display: block; border: 0; height: 32px; width: 170px;" />
        </div>
        <div style="padding: 32px;">
          ${bodyHtml}
        </div>
      </div>
      <p style="max-width: 480px; margin: 20px auto 0; text-align: center; font-size: 12px; color: #6E6151; line-height: 1.6;">
        ${escapeHtml(COMMON.footerTagline[locale])}<br/>
        <a href="https://cantia.ch" style="color: #A95C30; text-decoration: none; font-weight: 600;">cantia.ch</a>
      </p>
    </div>
  `.trim();
}

// eyebrow, title, paragraphs (first one dark, the others muted), optional
// numbered steps, button, help block and signature.
function body(locale: Locale, p: { eyebrow: string; title: string; paragraphs: string[]; stepsTitle?: string; steps?: string[]; cta: string; href: string }): string {
  const paras = p.paragraphs
    .map((text, i) => `<p style="margin: 0 0 16px; font-size: ${i === 0 ? 15 : 14}px; line-height: 1.6; color: ${i === 0 ? '#231A12' : '#6E6151'};">${escapeHtml(text)}</p>`)
    .join('');
  const steps = p.steps?.length
    ? `<p style="margin: 8px 0 12px; font-size: 14px; font-weight: 700; color: #231A12;">${escapeHtml(p.stepsTitle ?? '')}</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="width: 100%; margin: 0 0 12px;">
         ${p.steps
           .map(
             (s, i) => `<tr>
               <td style="width: 28px; vertical-align: top; padding: 0 0 12px;"><span style="display: inline-block; width: 20px; height: 20px; line-height: 20px; border-radius: 10px; background: #F7F1E6; color: #A95C30; font-size: 12px; font-weight: 700; text-align: center;">${i + 1}</span></td>
               <td style="vertical-align: top; padding: 0 0 12px; font-size: 14px; line-height: 1.5; color: #231A12;">${escapeHtml(s)}</td>
             </tr>`,
           )
           .join('')}
       </table>`
    : '';
  return `
    <p style="margin: 0 0 4px; font-size: 13px; font-weight: 700; color: #9C6510; text-transform: uppercase; letter-spacing: 0.6px;">${escapeHtml(p.eyebrow)}</p>
    <p style="margin: 0 0 20px; font-size: 22px; font-weight: 700; color: #231A12;">${escapeHtml(p.title)}</p>
    ${paras}
    ${steps}
    <p style="margin: 16px 0 32px; text-align: center;">
      <a href="${p.href}" style="display: inline-block; background: #A95C30; color: #fff; padding: 14px 28px; border-radius: 10px; font-weight: 700; text-decoration: none; font-size: 15px;">${escapeHtml(p.cta)}</a>
    </p>
    <div style="border-top: 1px solid #E6D8C2; padding-top: 20px;">
      <p style="margin: 0 0 8px; font-size: 14px; font-weight: 700; color: #231A12;">${escapeHtml(COMMON.helpTitle[locale])}</p>
      <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #6E6151;">${escapeHtml(COMMON.helpBody[locale])}</p>
      <p style="margin: 0; font-size: 14px; color: #231A12;">${escapeHtml(COMMON.signature[locale])}</p>
    </div>
  `;
}

async function ownerEmail(admin: Admin, organizationId: string): Promise<string | null> {
  const { data: owner } = await admin.from('organization_members').select('user_id').eq('organization_id', organizationId).eq('role', 'owner').maybeSingle();
  if (!owner) return null;
  const { data } = await admin.auth.admin.getUserById(owner.user_id);
  return data?.user?.email ?? null;
}

async function planName(admin: Admin, planId: string | null | undefined): Promise<string | null> {
  if (!planId) return null;
  const { data } = await admin.from('plans').select('name').eq('id', planId).maybeSingle();
  return data?.name ?? null;
}

// Claims the (organization, kind, key) slot, sends, and releases the claim
// if Resend refuses, so a later call can try again.
async function claimAndSend(
  admin: Admin,
  organizationId: string,
  kind: string,
  key: string,
  to: string,
  subject: string,
  html: string,
): Promise<'sent' | 'duplicate' | 'failed'> {
  const { data: claim, error } = await admin.from('billing_email_log').insert({ organization_id: organizationId, kind, key }).select('id').maybeSingle();
  if (error || !claim) return 'duplicate';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Cantia <noreply@cantia.ch>', reply_to: 'info@cantia.ch', to: [to], subject, html }),
  });
  if (!res.ok) {
    console.error('Resend error', kind, res.status, await res.text());
    await admin.from('billing_email_log').delete().eq('id', claim.id);
    return 'failed';
  }
  return 'sent';
}

async function loadOrg(admin: Admin, id: string) {
  const { data } = await admin.from('organizations').select('id, name, locale, plan_id, subscription_status').eq('id', id).maybeSingle();
  return data as { id: string; name: string; locale: string | null; plan_id: string | null; subscription_status: string | null } | null;
}

function formatSize(bytes: number, locale: Locale): string {
  const gb = bytes / 1024 ** 3;
  const unit = locale === 'fr' ? (gb >= 1 ? 'Go' : 'Mo') : gb >= 1 ? 'GB' : 'MB';
  const value = gb >= 1 ? gb : bytes / 1024 ** 2;
  const text = value >= 10 ? Math.round(value).toString() : value.toFixed(1);
  return `${locale === 'de' ? text : text.replace('.', ',')} ${unit}`.replace(',0 ', ' ');
}

async function limitScan(admin: Admin, dryRun: boolean) {
  const { data: orgs } = await admin
    .from('organizations')
    .select('id, name, locale, plan_id, plans(name, max_members, storage_quota_mb)')
    .not('plan_id', 'is', null)
    .in('subscription_status', ['active', 'trialing']);
  const results: Array<Record<string, unknown>> = [];
  for (const org of (orgs ?? []) as any[]) {
    const plan = org.plans;
    if (!plan) continue;
    const locale = resolveLocale(org);
    const checks: Array<{ resource: 'members' | 'storage'; used: number; max: number }> = [];
    if (plan.max_members && plan.max_members < 9999) {
      const { count } = await admin.from('organization_members').select('user_id', { count: 'exact', head: true }).eq('organization_id', org.id);
      checks.push({ resource: 'members', used: count ?? 0, max: plan.max_members });
    }
    if (plan.storage_quota_mb) {
      const { data: bytes } = await admin.rpc('get_storage_usage_bytes', { org_id: org.id });
      checks.push({ resource: 'storage', used: Number(bytes ?? 0), max: plan.storage_quota_mb * 1024 * 1024 });
    }
    for (const c of checks) {
      if (c.used < c.max * LIMIT_RATIO) continue;
      if (dryRun) {
        results.push({ org: org.id, resource: c.resource, used: c.used, max: c.max });
        continue;
      }
      const email = await ownerEmail(admin, org.id);
      if (!email) continue;
      const members = c.resource === 'members';
      const vars = {
        org: org.name,
        plan: plan.name,
        used: members ? String(c.used) : formatSize(c.used, locale),
        max: members ? String(c.max) : formatSize(c.max, locale),
      };
      const html = shell(
        body(locale, {
          eyebrow: LIMIT.eyebrow[locale],
          title: (members ? LIMIT.titleMembers : LIMIT.titleStorage)[locale],
          paragraphs: [fill((members ? LIMIT.introMembers : LIMIT.introStorage)[locale], vars), (members ? LIMIT.adviceMembers : LIMIT.adviceStorage)[locale]],
          cta: LIMIT.cta[locale],
          href: `${APP_URL}/compte/facturation`,
        }),
        locale,
      );
      const subject = (members ? LIMIT.subjectMembers : LIMIT.subjectStorage)[locale];
      const status = await claimAndSend(admin, org.id, 'limit', `${c.resource}:${org.plan_id}`, email, subject, html);
      results.push({ org: org.id, resource: c.resource, status });
    }
  }
  return results;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!DISPATCH_SECRET || req.headers.get('x-dispatch-secret') !== DISPATCH_SECRET) return json({ error: 'unauthorized' }, 401);
  if (!Deno.env.get('RESEND_API_KEY')) return json({ error: 'not configured' }, 500);

  try {
    const input = await req.json().catch(() => ({}));
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    if (input.kind === 'limit_scan') {
      return json({ ok: true, results: await limitScan(admin, input.dry_run === true) });
    }

    const org = input.organization_id ? await loadOrg(admin, input.organization_id) : null;
    if (!org) return json({ error: 'Entreprise introuvable.' }, 404);
    const locale = resolveLocale(org);
    const email = await ownerEmail(admin, org.id);
    if (!email) return json({ ok: true, skipped: 'no owner e-mail' });

    if (input.kind === 'welcome') {
      const plan = (await planName(admin, input.plan_id ?? org.plan_id)) ?? 'Cantia';
      const paragraphs = [fill(WELCOME.intro[locale], { org: org.name, plan })];
      if (input.trial_end) paragraphs.push(fill(WELCOME.trial[locale], { date: formatDate(input.trial_end, locale) }));
      const html = shell(
        body(locale, {
          eyebrow: WELCOME.eyebrow[locale],
          title: WELCOME.title[locale],
          paragraphs,
          stepsTitle: WELCOME.stepsTitle[locale],
          steps: [WELCOME.step1[locale], WELCOME.step2[locale], WELCOME.step3[locale]],
          cta: WELCOME.cta[locale],
          href: APP_URL,
        }),
        locale,
      );
      return json({ ok: true, status: await claimAndSend(admin, org.id, 'welcome', 'once', email, WELCOME.subject[locale], html) });
    }

    if (input.kind === 'cancel_scheduled') {
      if (!input.cancel_at) return json({ error: 'cancel_at requis' }, 400);
      const html = shell(
        body(locale, {
          eyebrow: CANCEL.eyebrow[locale],
          title: CANCEL.title[locale],
          paragraphs: [
            fill(CANCEL.intro[locale], { org: org.name, date: formatDate(input.cancel_at, locale) }),
            CANCEL.after[locale],
            ...(org.subscription_status === 'trialing' ? [CANCEL.askWhy[locale]] : []),
            CANCEL.undo[locale],
          ],
          cta: CANCEL.cta[locale],
          href: `${APP_URL}/compte/facturation`,
        }),
        locale,
      );
      const key = new Date(input.cancel_at).toISOString();
      return json({ ok: true, status: await claimAndSend(admin, org.id, 'cancel_scheduled', key, email, CANCEL.subject[locale], html) });
    }

    if (input.kind === 'plan_changed') {
      if (!input.event_id) return json({ error: 'event_id requis' }, 400);
      const to = (await planName(admin, input.to)) ?? input.to;
      const from = (await planName(admin, input.from)) ?? input.from;
      const paragraphs = [fill(PLAN.intro[locale], { org: org.name, from, plan: to })];
      if (typeof input.amount_chf === 'number') {
        const price = fill((input.interval === 'year' ? COMMON.perYear : COMMON.perMonth)[locale], { price: formatChf(input.amount_chf) });
        paragraphs.push(`${fill(PLAN.price[locale], { price })} ${PLAN.prorata[locale]}`);
      } else {
        paragraphs.push(PLAN.prorata[locale]);
      }
      const html = shell(
        body(locale, {
          eyebrow: PLAN.eyebrow[locale],
          title: fill(PLAN.title[locale], { plan: to }),
          paragraphs,
          cta: PLAN.cta[locale],
          href: `${APP_URL}/compte/facturation`,
        }),
        locale,
      );
      return json({ ok: true, status: await claimAndSend(admin, org.id, 'plan_changed', String(input.event_id), email, PLAN.subject[locale], html) });
    }

    return json({ error: 'kind inconnu' }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

function json(b: unknown, status = 200): Response {
  return new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
