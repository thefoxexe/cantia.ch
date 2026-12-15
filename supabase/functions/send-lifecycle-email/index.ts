import { createClient } from 'npm:@supabase/supabase-js@2';

// Short follow-up notes from the Cantia team, sent by the hourly cron
// send_lifecycle_emails() (migration 20261216120000_lifecycle_emails.sql):
//   nocard_2  5 days after a sign-up that never chose a plan (no card)
//   nocard_3  9 days after: the last message of that series
//   winback   3 weeks after a trial that was cancelled before paying
// Nothing goes to people in a normal trial. The first no-card note (2 days)
// stays in send-signup-reminder-email; the cancellation itself is confirmed
// by send-billing-email (cancel_scheduled), which asks why during a trial.
// Each send is claimed first in billing_email_log (organization, kind), so a
// second run never sends twice. Internal only (dispatch secret). A test send
// ({ kind, testEmail, testLocale }) writes nothing.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const APP_URL = 'https://app.cantia.ch';
const FROM = 'Cantia <info@cantia.ch>';
const DISPATCH_SECRET = Deno.env.get('DISPATCH_SECRET');

type Locale = 'fr' | 'de' | 'it';
type Kind = 'nocard_2' | 'nocard_3' | 'winback';
const KINDS: Kind[] = ['nocard_2', 'nocard_3', 'winback'];

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

interface Copy {
  subject: (org: string) => string;
  // Paragraphs; '{link}' marks the paragraph that ends with the button link.
  body: (org: string) => string[];
  cta: string;
}

const HELLO: Record<Locale, (n: string) => string> = {
  fr: (n) => (n ? `Bonjour ${n},` : 'Bonjour,'),
  de: (n) => (n ? `Grüezi ${n}` : 'Grüezi'),
  it: (n) => (n ? `Buongiorno ${n},` : 'Buongiorno,'),
};
const SIGN: Record<Locale, string> = { fr: 'L’équipe Cantia', de: 'Ihr Cantia-Team', it: 'Il team Cantia' };

const COPY: Record<Kind, Record<Locale, Copy>> = {
  nocard_2: {
    fr: {
      subject: (org) => `Ce que Cantia fait pour ${org}`,
      body: () => [
        'Avec Cantia, vous faites vos devis et factures depuis le chantier, votre équipe voit son planning et saisit ses heures sur son téléphone, et vos chantiers restent au même endroit avec photos, rapports et documents. Les données sont hébergées en Suisse.',
        'Vous pouvez aussi importer vos clients et votre catalogue depuis vos anciens fichiers, ou laisser notre service de mise en route s’en charger, pour démarrer avec vos propres données.',
      ],
      cta: 'Choisir ma formule et démarrer l’essai',
    },
    de: {
      subject: (org) => `Was Cantia für ${org} erledigt`,
      body: () => [
        'Mit Cantia erstellen Sie Offerten und Rechnungen direkt von der Baustelle aus, Ihr Team sieht seine Planung und erfasst die Stunden auf dem Handy, und Ihre Baustellen bleiben an einem Ort mit Fotos, Rapporten und Dokumenten. Die Daten werden in der Schweiz gespeichert.',
        'Sie können auch Ihre Kunden und Ihren Katalog aus Ihren bisherigen Dateien importieren oder unseren Einrichtungsservice damit beauftragen, damit Sie mit Ihren eigenen Daten starten.',
      ],
      cta: 'Plan wählen und Testphase starten',
    },
    it: {
      subject: (org) => `Cosa fa Cantia per ${org}`,
      body: () => [
        'Con Cantia prepara preventivi e fatture direttamente dal cantiere, la sua squadra vede la pianificazione e registra le ore sul telefono, e i cantieri restano in un unico posto con foto, rapporti e documenti. I dati sono ospitati in Svizzera.',
        'Può anche importare clienti e catalogo dai suoi vecchi file, oppure affidarli al nostro servizio di avvio, per partire con i suoi dati.',
      ],
      cta: 'Scegliere il piano e iniziare la prova',
    },
  },
  nocard_3: {
    fr: {
      subject: () => 'On vous aide à démarrer ?',
      body: () => [
        'Nous ne vous écrirons plus après ce message. Si le moment n’est pas le bon, aucun souci : votre compte reste là.',
        'Si vous hésitez encore, dites-nous ce qui vous manque en répondant à cet e-mail. Une vraie personne vous répond.',
      ],
      cta: 'Terminer mon inscription',
    },
    de: {
      subject: () => 'Sollen wir Ihnen beim Start helfen?',
      body: () => [
        'Nach dieser Nachricht schreiben wir Ihnen nicht mehr. Wenn der Zeitpunkt nicht passt, kein Problem: Ihr Konto bleibt bestehen.',
        'Falls Sie noch zögern, sagen Sie uns, was Ihnen fehlt, indem Sie auf diese E-Mail antworten. Ein Mensch antwortet Ihnen.',
      ],
      cta: 'Anmeldung abschliessen',
    },
    it: {
      subject: () => 'La aiutiamo a iniziare?',
      body: () => [
        'Dopo questo messaggio non le scriveremo più. Se non è il momento giusto, nessun problema: il suo account resta disponibile.',
        'Se è ancora indeciso, ci dica cosa le manca rispondendo a questa e-mail. Le risponde una persona vera.',
      ],
      cta: 'Concludere l’iscrizione',
    },
  },
  winback: {
    fr: {
      subject: () => 'Cantia a évolué depuis votre essai',
      body: () => [
        'Parmi les nouveautés récentes : un lien d’équipe à poster dans votre groupe WhatsApp pour que chacun rejoigne l’entreprise en une minute, les mandats réguliers avec la facture du mois préparée automatiquement, et des modèles de devis prêts pour votre métier.',
        'Votre compte et vos données sont toujours là. Si vous voulez réessayer, il suffit de reprendre une formule.',
      ],
      cta: 'Reprendre Cantia',
    },
    de: {
      subject: () => 'Cantia hat sich seit Ihrer Testphase weiterentwickelt',
      body: () => [
        'Zu den Neuerungen gehören: ein Team-Link für Ihre WhatsApp-Gruppe, über den alle in einer Minute dem Unternehmen beitreten, regelmässige Mandate mit automatisch vorbereiteter Monatsrechnung und Offertvorlagen für Ihr Handwerk.',
        'Ihr Konto und Ihre Daten sind noch da. Wenn Sie es nochmals versuchen möchten, wählen Sie einfach wieder einen Plan.',
      ],
      cta: 'Cantia wieder nutzen',
    },
    it: {
      subject: () => 'Cantia è cambiata dalla sua prova',
      body: () => [
        'Tra le novità recenti: un link della squadra da pubblicare nel gruppo WhatsApp, così ognuno entra nell’azienda in un minuto, i mandati regolari con la fattura del mese preparata automaticamente e modelli di preventivo pronti per il suo mestiere.',
        'Il suo account e i suoi dati sono ancora lì. Se vuole riprovare, basta scegliere di nuovo un piano.',
      ],
      cta: 'Riprendere Cantia',
    },
  },
};

function buildHtml(kind: Kind, locale: Locale, orgName: string, firstName: string): { subject: string; html: string } {
  const c = COPY[kind][locale];
  const link = `${APP_URL}/choose-plan?locale=${locale}`;
  const p = (html: string) => `<p style="margin:0 0 14px;">${html}</p>`;
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#222;max-width:560px;">
${p(escapeHtml(HELLO[locale](firstName)))}
${c.body(orgName).map((t) => p(escapeHtml(t))).join('\n')}
${p(`<a href="${link}" style="color:#A95C30;font-weight:600;">${escapeHtml(c.cta)}</a>`)}
${p(escapeHtml(SIGN[locale]))}
</div>`;
  return { subject: c.subject(orgName), html };
}

async function send(apiKey: string, to: string, subject: string, html: string): Promise<boolean> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, reply_to: 'info@cantia.ch', to: [to], subject, html }),
  });
  if (!res.ok) console.error('Resend error', res.status, await res.text());
  return res.ok;
}

function resolveLocale(v: string | null | undefined): Locale {
  return v === 'de' ? 'de' : v === 'it' ? 'it' : 'fr';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!DISPATCH_SECRET || req.headers.get('x-dispatch-secret') !== DISPATCH_SECRET) return json({ error: 'unauthorized' }, 401);
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return json({ error: 'not configured' }, 500);

  try {
    const { kind, organization_id, testEmail, testLocale } = await req.json();
    if (!KINDS.includes(kind)) return json({ error: 'kind inconnu' }, 400);

    if (testEmail) {
      const { subject, html } = buildHtml(kind, resolveLocale(testLocale), 'Votre Entreprise', 'Jean');
      return json({ ok: await send(apiKey, testEmail, `[TEST] ${subject}`, html), test: true });
    }
    if (!organization_id) return json({ error: 'organization_id requis' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: org } = await admin
      .from('organizations')
      .select('id, name, locale, plan_id, subscription_status, is_internal')
      .eq('id', organization_id)
      .maybeSingle();
    if (!org || org.is_internal) return json({ ok: true, skipped: 'no org' });
    // Checked again at send time: someone who took a plan meanwhile gets nothing.
    if (org.plan_id || org.subscription_status === 'active' || org.subscription_status === 'trialing') {
      return json({ ok: true, skipped: 'has plan' });
    }

    const { data: claim } = await admin
      .from('billing_email_log')
      .insert({ organization_id, kind, key: 'once' })
      .select('id')
      .maybeSingle();
    if (!claim) return json({ ok: true, skipped: 'already sent' });

    const { data: owner } = await admin
      .from('organization_members')
      .select('user_id, full_name, locale')
      .eq('organization_id', organization_id)
      .eq('role', 'owner')
      .maybeSingle();
    const { data: auth } = owner ? await admin.auth.admin.getUserById(owner.user_id) : { data: null };
    const email = auth?.user?.email;
    if (!email) return json({ ok: true, skipped: 'no owner e-mail' });

    const locale = resolveLocale(owner?.locale || org.locale);
    const firstName = String(owner?.full_name ?? '').trim().split(/\s+/)[0] ?? '';
    const { subject, html } = buildHtml(kind, locale, org.name, firstName);
    const ok = await send(apiKey, email, subject, html);
    // A failed send frees the slot for the next run.
    if (!ok) await admin.from('billing_email_log').delete().eq('id', claim.id);
    return json({ ok });
  } catch (err) {
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
