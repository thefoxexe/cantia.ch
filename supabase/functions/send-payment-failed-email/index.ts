import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const APP_URL = 'https://app.cantia.ch';

// Internal-only, same shared-secret convention as send-trial-ended-email —
// invoked exclusively by stripe-webhook's customer.subscription.updated
// handler the moment a charge failure actually cuts off access (the
// !hasAccess && orgBefore?.plan_id transition), never by a client.
const DISPATCH_SECRET = Deno.env.get('DISPATCH_SECRET');

type Locale = 'fr' | 'de' | 'it';

function resolveLocale(org: any): Locale {
  return org?.locale === 'de' ? 'de' : org?.locale === 'it' ? 'it' : 'fr';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const LABELS = {
  subject: {
    fr: 'Le paiement de votre abonnement Cantia n’est pas passé',
    de: 'Die Zahlung für Ihr Cantia-Abonnement ist fehlgeschlagen',
    it: 'Il pagamento del suo abbonamento Cantia non è andato a buon fine',
  },
  eyebrow: { fr: 'Paiement échoué', de: 'Zahlung fehlgeschlagen', it: 'Pagamento non riuscito' },
  title: { fr: 'Le paiement n’est pas passé', de: 'Die Zahlung ist fehlgeschlagen', it: 'Il pagamento non è riuscito' },
  intro: {
    fr: 'Le dernier prélèvement de l’abonnement Cantia de {org} a été refusé par la banque. Les causes les plus fréquentes sont une carte expirée, un plafond atteint ou un solde insuffisant. En attendant, l’accès à Cantia est suspendu pour toute l’équipe.',
    de: 'Die letzte Abbuchung für das Cantia-Abonnement von {org} wurde von der Bank abgelehnt. Häufige Gründe sind eine abgelaufene Karte, ein erreichtes Limit oder ein ungenügender Saldo. Bis dahin ist der Zugriff auf Cantia für das ganze Team gesperrt.',
    it: 'L’ultimo addebito dell’abbonamento Cantia di {org} è stato rifiutato dalla banca. Le cause più frequenti sono una carta scaduta, un limite raggiunto o un saldo insufficiente. Nel frattempo l’accesso a Cantia è sospeso per tutto il team.',
  },
  reassure: {
    fr: 'Vos devis, factures et projets restent intacts. L’accès revient dès que le paiement est réglé.',
    de: 'Ihre Offerten, Rechnungen und Projekte bleiben erhalten. Der Zugriff ist wieder da, sobald die Zahlung erfolgt ist.',
    it: 'I suoi preventivi, fatture e progetti restano intatti. L’accesso torna non appena il pagamento è regolato.',
  },
  cta: { fr: 'Mettre à jour mon paiement', de: 'Zahlung aktualisieren', it: 'Aggiorni il pagamento' },
  helpTitle: { fr: 'Besoin d’aide ?', de: 'Brauchen Sie Hilfe?', it: 'Ha bisogno di aiuto?' },
  helpBody: {
    fr: 'Un problème avec votre banque ou votre carte ? Répondez à ce message, nous trouverons une solution avec vous.',
    de: 'Ein Problem mit Ihrer Bank oder Karte? Antworten Sie auf diese Nachricht, wir finden gemeinsam eine Lösung.',
    it: 'Un problema con la banca o la carta? Risponda a questo messaggio, troveremo insieme una soluzione.',
  },
  footerTagline: {
    fr: 'Cantia · Logiciel de gestion suisse',
    de: 'Cantia · Schweizer Verwaltungssoftware',
    it: 'Cantia · Software gestionale svizzero',
  },
} as const;

function t(locale: Locale, key: keyof typeof LABELS, vars?: Record<string, string>): string {
  let text: string = LABELS[key][locale];
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, v);
  return text;
}

function buildBrandedEmailShell(bodyHtml: string, locale: Locale): string {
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
        ${escapeHtml(t(locale, 'footerTagline'))}<br/>
        <a href="https://cantia.ch" style="color: #A95C30; text-decoration: none; font-weight: 600;">cantia.ch</a>
      </p>
    </div>
  `.trim();
}

async function sendResendEmail(params: { apiKey: string; from: string; replyTo?: string; to: string[]; subject: string; html: string }): Promise<{ ok: boolean }> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${params.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: params.from, to: params.to, reply_to: params.replyTo, subject: params.subject, html: params.html }),
  });
  if (!res.ok) console.error('Resend error', res.status, await res.text());
  return { ok: res.ok };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  if (!DISPATCH_SECRET || req.headers.get('x-dispatch-secret') !== DISPATCH_SECRET) {
    return json({ error: 'unauthorized' }, 401);
  }

  try {
    const { organization_id } = await req.json();
    if (!organization_id) return json({ error: 'organization_id requis' }, 400);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: org } = await admin
      .from('organizations')
      .select('id, name, locale, payment_failed_email_sent_at')
      .eq('id', organization_id)
      .maybeSingle();
    if (!org) return json({ error: 'Entreprise introuvable.' }, 404);

    // Idempotency claim, same pattern as send-trial-ended-email — whichever
    // call gets here first (Stripe can redeliver the same webhook event)
    // claims the send. Unlike the trial-ended flag, stripe-webhook clears
    // this column back to null the moment access is restored, so a later,
    // genuinely new payment failure on the same organization sends again.
    if (org.payment_failed_email_sent_at) return json({ ok: true, skipped: true });

    const { data: claim } = await admin
      .from('organizations')
      .update({ payment_failed_email_sent_at: new Date().toISOString() })
      .eq('id', organization_id)
      .is('payment_failed_email_sent_at', null)
      .select('id')
      .maybeSingle();
    if (!claim) return json({ ok: true, skipped: true });

    const { data: owner } = await admin
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', organization_id)
      .eq('role', 'owner')
      .maybeSingle();
    if (!owner) return json({ ok: true, skipped: true });

    const { data: ownerAuth } = await admin.auth.admin.getUserById(owner.user_id);
    const email = ownerAuth?.user?.email;
    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!email || !apiKey) return json({ ok: true, skipped: true });

    const locale = resolveLocale(org);
    const html = buildBrandedEmailShell(
      `
      <p style="margin: 0 0 4px; font-size: 13px; font-weight: 700; color: #9C6510; text-transform: uppercase; letter-spacing: 0.6px;">${escapeHtml(t(locale, 'eyebrow'))}</p>
      <p style="margin: 0 0 20px; font-size: 22px; font-weight: 700; color: #231A12;">${escapeHtml(t(locale, 'title'))}</p>
      <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #231A12;">${escapeHtml(t(locale, 'intro', { org: org.name }))}</p>
      <p style="margin: 0 0 28px; font-size: 14px; line-height: 1.6; color: #6E6151;">${escapeHtml(t(locale, 'reassure'))}</p>
      <p style="margin: 0 0 32px; text-align: center;">
        <a href="${APP_URL}/choose-plan?locale=${locale}" style="display: inline-block; background: #A95C30; color: #fff; padding: 14px 28px; border-radius: 10px; font-weight: 700; text-decoration: none; font-size: 15px;">${escapeHtml(t(locale, 'cta'))}</a>
      </p>
      <div style="border-top: 1px solid #E6D8C2; padding-top: 20px;">
        <p style="margin: 0 0 8px; font-size: 14px; font-weight: 700; color: #231A12;">${escapeHtml(t(locale, 'helpTitle'))}</p>
        <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #6E6151;">${escapeHtml(t(locale, 'helpBody'))}</p>
      </div>
    `,
      locale,
    );

    await sendResendEmail({
      apiKey,
      from: 'Cantia <noreply@cantia.ch>',
      replyTo: 'info@cantia.ch',
      to: [email],
      subject: t(locale, 'subject'),
      html,
    });

    return json({ ok: true });
  } catch (err) {
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
