import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const APP_URL = 'https://app.cantia.ch';

// Internal-only — invoked either by pg_net from
// send_incomplete_signup_reminders() (real sends, gated by organization_id +
// the idempotency guard below) or directly by an admin's test send
// (testEmail, no organization_id, no DB write at all). Same shared secret as
// dispatch-notification/send-trial-ended-email, see
// 20260828140000_dispatch_secret_vault.sql. Self-contained rather than
// importing from ../_shared — the deploy tool can't resolve those relative
// imports (same issue as every other function deployed this way).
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

// A short, plain note from the Cantia team: first name, one clear next
// step, and replies land on info@cantia.ch. No marketing layout.
const FROM = 'Cantia <info@cantia.ch>';

const COPY: Record<Locale, { subject: string; hello: (name: string) => string; body: (org: string, link: string) => string[]; bye: string; sign: string }> = {
  fr: {
    subject: 'Votre compte Cantia est presque prêt',
    hello: (name) => (name ? `Bonjour ${name},` : 'Bonjour,'),
    body: (org, link) => [
      `Vous avez créé un compte Cantia pour ${org} il y a quelques jours, mais l’inscription n’est pas terminée.`,
      `Il ne reste qu’une étape : choisir votre formule. Les 14 jours d’essai commencent à ce moment-là, rien n’est débité avant la fin, et vous pouvez résilier à tout moment pendant l’essai. <a href="${link}" style="color:#A95C30;">Terminer mon inscription</a>`,
      'Si quelque chose vous a arrêté, une question sur les formules ou sur la carte demandée, répondez simplement à ce message. Nous vous répondons rapidement.',
    ],
    bye: 'Bonne journée,',
    sign: 'L’équipe Cantia',
  },
  de: {
    subject: 'Ihr Cantia-Konto ist fast bereit',
    hello: (name) => (name ? `Grüezi ${name}` : 'Grüezi'),
    body: (org, link) => [
      `Sie haben vor ein paar Tagen ein Cantia-Konto für ${org} erstellt, die Anmeldung ist aber noch nicht abgeschlossen.`,
      `Es fehlt nur noch ein Schritt: die Wahl Ihres Plans. Die 14 Tage Testphase beginnen dann, vorher wird nichts belastet, und Sie können während der Testphase jederzeit kündigen. <a href="${link}" style="color:#A95C30;">Anmeldung abschliessen</a>`,
      'Hat Sie etwas aufgehalten, etwa eine Frage zu den Plänen oder zur Karte für die Testphase? Antworten Sie einfach auf diese Nachricht. Wir melden uns rasch.',
    ],
    bye: 'Freundliche Grüsse',
    sign: 'Ihr Cantia-Team',
  },
  it: {
    subject: 'Il suo account Cantia è quasi pronto',
    hello: (name) => (name ? `Buongiorno ${name},` : 'Buongiorno,'),
    body: (org, link) => [
      `Qualche giorno fa ha creato un account Cantia per ${org}, ma l’iscrizione non è ancora conclusa.`,
      `Manca un solo passo: scegliere il piano. I 14 giorni di prova iniziano in quel momento, nulla viene addebitato prima della fine e può disdire in qualsiasi momento durante la prova. <a href="${link}" style="color:#A95C30;">Concludere l’iscrizione</a>`,
      'Se qualcosa l’ha fermata, una domanda sui piani o sulla carta richiesta per la prova, risponda semplicemente a questo messaggio. Le rispondiamo rapidamente.',
    ],
    bye: 'Cordiali saluti,',
    sign: 'Il team Cantia',
  },
};

function buildHtml(orgName: string, firstName: string, locale: Locale): string {
  const c = COPY[locale];
  const link = `${APP_URL}/choose-plan?locale=${locale}`;
  const p = (html: string) => `<p style="margin:0 0 14px;">${html}</p>`;
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#222;max-width:560px;">
${p(escapeHtml(c.hello(firstName)))}
${c.body(escapeHtml(orgName), link).map(p).join('\n')}
${p(`${escapeHtml(c.bye)}<br/>${escapeHtml(c.sign)}`)}
</div>`;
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
    const { organization_id, testEmail, testLocale } = await req.json();
    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) return json({ error: 'Service mail non configuré.' }, 500);

    // Test mode: no DB read, no idempotency write, no owner lookup — just a
    // one-off send to whatever address the admin composer passed, with a
    // placeholder org name, so the exact real template can be reviewed
    // before the automation is scheduled for real accounts.
    if (testEmail) {
      const locale: Locale = testLocale === 'de' || testLocale === 'it' ? testLocale : 'fr';
      const html = buildHtml('Votre Entreprise', 'Jean', locale);
      const { ok } = await sendResendEmail({
        apiKey,
        from: FROM,
        replyTo: 'info@cantia.ch',
        to: [testEmail],
        subject: `[TEST] ${COPY[locale].subject}`,
        html,
      });
      if (!ok) return json({ error: "Échec de l'envoi du test." }, 500);
      return json({ ok: true, test: true });
    }

    if (!organization_id) return json({ error: 'organization_id ou testEmail requis' }, 400);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: org } = await admin
      .from('organizations')
      .select('id, name, locale, signup_reminder_email_sent_at')
      .eq('id', organization_id)
      .maybeSingle();
    if (!org) return json({ error: 'Entreprise introuvable.' }, 404);

    // Idempotency guard — a retried/duplicate call is a silent no-op rather
    // than a second reminder.
    if (org.signup_reminder_email_sent_at) return json({ ok: true, skipped: true });

    const { data: claim } = await admin
      .from('organizations')
      .update({ signup_reminder_email_sent_at: new Date().toISOString() })
      .eq('id', organization_id)
      .is('signup_reminder_email_sent_at', null)
      .select('id')
      .maybeSingle();
    if (!claim) return json({ ok: true, skipped: true });

    const { data: owner } = await admin
      .from('organization_members')
      .select('user_id, full_name, locale')
      .eq('organization_id', organization_id)
      .eq('role', 'owner')
      .maybeSingle();
    if (!owner) return json({ ok: true, skipped: true });

    const { data: ownerAuth } = await admin.auth.admin.getUserById(owner.user_id);
    const email = ownerAuth?.user?.email;
    if (!email) return json({ ok: true, skipped: true });

    // The language the owner uses in the app, else the company's.
    const locale = resolveLocale({ locale: owner.locale || org.locale });
    const firstName = String(owner.full_name ?? '').trim().split(/\s+/)[0] ?? '';
    const html = buildHtml(org.name, firstName, locale);

    await sendResendEmail({
      apiKey,
      from: FROM,
      replyTo: 'info@cantia.ch',
      to: [email],
      subject: COPY[locale].subject,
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
