import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@17.5.0';

// Daily (cron « card-expiring-emails »): warns the owner when the card on
// file expires before the next renewal of the Cantia subscription, with a
// link to update it. A renewal alone sends nothing. Once per renewal date
// (organizations.card_expiring_email_for). Internal only: dispatch secret.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const APP_URL = 'https://app.cantia.ch';
const DISPATCH_SECRET = Deno.env.get('DISPATCH_SECRET');
// How far ahead a renewal is checked.
const WINDOW_DAYS = 10;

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
    fr: 'Votre carte expire avant le renouvellement de Cantia',
    de: 'Ihre Karte läuft vor der Verlängerung von Cantia ab',
    it: 'La sua carta scade prima del rinnovo di Cantia',
  },
  eyebrow: { fr: 'Moyen de paiement', de: 'Zahlungsmittel', it: 'Metodo di pagamento' },
  title: { fr: 'Votre carte arrive à expiration', de: 'Ihre Karte läuft ab', it: 'La sua carta sta per scadere' },
  intro: {
    fr: 'Votre abonnement Cantia ({org}) se renouvelle le {date}. La carte enregistrée ({card}) expire à la fin de {exp} : le prélèvement ne pourra pas passer avec elle.',
    de: 'Ihr Cantia-Abonnement ({org}) verlängert sich am {date}. Die hinterlegte Karte ({card}) läuft Ende {exp} ab: Die Abbuchung wird damit nicht möglich sein.',
    it: 'Il suo abbonamento Cantia ({org}) si rinnova il {date}. La carta registrata ({card}) scade alla fine di {exp}: l’addebito non potrà andare a buon fine.',
  },
  action: {
    fr: 'Pour éviter toute interruption, ajoutez une nouvelle carte avant cette date : Paramètres, Abonnement, puis « Ouvrir le portail ». Cela prend une minute.',
    de: 'Um eine Unterbrechung zu vermeiden, hinterlegen Sie vor diesem Datum eine neue Karte: Einstellungen, Abonnement, dann « Portal öffnen ». Das dauert eine Minute.',
    it: 'Per evitare interruzioni, aggiunga una nuova carta prima di questa data: Impostazioni, Abbonamento, poi « Aprire il portale ». Ci vuole un minuto.',
  },
  cta: { fr: 'Mettre à jour ma carte', de: 'Karte aktualisieren', it: 'Aggiornare la carta' },
  helpTitle: { fr: 'Besoin d’aide ?', de: 'Brauchen Sie Hilfe?', it: 'Ha bisogno di aiuto?' },
  helpBody: {
    fr: 'Répondez simplement à ce message, nous vous aidons volontiers.',
    de: 'Antworten Sie einfach auf diese Nachricht, wir helfen Ihnen gerne.',
    it: 'Risponda semplicemente a questo messaggio, la aiutiamo volentieri.',
  },
  signature: { fr: 'L’équipe Cantia', de: 'Das Cantia-Team', it: 'Il team Cantia' },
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

const INTL: Record<Locale, string> = { fr: 'fr-CH', de: 'de-CH', it: 'it-CH' };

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

// The card on file for this subscription: the subscription's own default,
// else the customer's invoice default.
async function cardOf(stripe: Stripe, sub: Stripe.Subscription): Promise<Stripe.PaymentMethod.Card | null> {
  let pm = sub.default_payment_method as Stripe.PaymentMethod | string | null;
  if (!pm) {
    const customer = (await stripe.customers.retrieve(sub.customer as string, { expand: ['invoice_settings.default_payment_method'] })) as Stripe.Customer;
    if ((customer as any).deleted) return null;
    pm = customer.invoice_settings?.default_payment_method as Stripe.PaymentMethod | string | null;
  }
  if (typeof pm === 'string') pm = await stripe.paymentMethods.retrieve(pm);
  return pm?.card ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!DISPATCH_SECRET || req.headers.get('x-dispatch-secret') !== DISPATCH_SECRET) {
    return json({ error: 'unauthorized' }, 401);
  }

  try {
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!stripeKey || !apiKey) return json({ error: 'not configured' }, 500);
    const stripe = new Stripe(stripeKey, { apiVersion: '2025-03-31.basil', httpClient: Stripe.createFetchHttpClient() });
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    // { dry_run: true }: lists what would be sent, sends nothing.
    const body = await req.json().catch(() => ({}));
    const dryRun = body?.dry_run === true;

    const { data: orgs } = await admin
      .from('organizations')
      .select('id, name, locale, stripe_subscription_id, subscription_status, subscription_cancel_at, card_expiring_email_for')
      .not('stripe_subscription_id', 'is', null)
      .in('subscription_status', ['active', 'trialing']);

    const now = Date.now();
    const results: Array<Record<string, unknown>> = [];
    for (const org of orgs ?? []) {
      try {
        // A cancellation is scheduled: there is no renewal to pay.
        if (org.subscription_cancel_at) continue;
        const sub = await stripe.subscriptions.retrieve(org.stripe_subscription_id, { expand: ['default_payment_method'] });
        if (!['active', 'trialing'].includes(sub.status) || sub.cancel_at_period_end || sub.cancel_at) continue;
        const renewal = sub.status === 'trialing' && sub.trial_end ? sub.trial_end : sub.items.data[0]?.current_period_end;
        if (!renewal) continue;
        const renewalMs = renewal * 1000;
        if (renewalMs < now || renewalMs > now + WINDOW_DAYS * 86400000) continue;
        const renewalIso = new Date(renewalMs).toISOString();
        if (org.card_expiring_email_for && new Date(org.card_expiring_email_for).getTime() === renewalMs) continue;

        const card = await cardOf(stripe, sub);
        if (!card) continue;
        // A card is valid until the last day of its expiry month.
        const validUntil = Date.UTC(card.exp_year, card.exp_month, 1); // first day of the next month
        if (validUntil > renewalMs) continue;

        const { data: owner } = await admin
          .from('organization_members')
          .select('user_id')
          .eq('organization_id', org.id)
          .eq('role', 'owner')
          .maybeSingle();
        if (!owner) continue;
        const { data: ownerAuth } = await admin.auth.admin.getUserById(owner.user_id);
        const email = ownerAuth?.user?.email;
        if (!email) continue;

        const locale = resolveLocale(org);
        const date = new Date(renewalMs).toLocaleDateString(INTL[locale], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Zurich' });
        const exp = new Date(Date.UTC(card.exp_year, card.exp_month - 1, 15)).toLocaleDateString(INTL[locale], { month: 'long', year: 'numeric', timeZone: 'UTC' });
        const brand = card.brand ? card.brand.charAt(0).toUpperCase() + card.brand.slice(1) : '';
        const cardLabel = `${brand} •••• ${card.last4}`.trim();

        if (dryRun) {
          results.push({ org: org.id, renewal: renewalIso, card: cardLabel, exp: `${card.exp_month}/${card.exp_year}` });
          continue;
        }

        // Claim first (once per renewal date), then send.
        const { data: claim } = await admin
          .from('organizations')
          .update({ card_expiring_email_for: renewalIso })
          .eq('id', org.id)
          .or(`card_expiring_email_for.is.null,card_expiring_email_for.neq."${renewalIso}"`)
          .select('id')
          .maybeSingle();
        if (!claim) continue;

        const html = buildBrandedEmailShell(
          `
          <p style="margin: 0 0 4px; font-size: 13px; font-weight: 700; color: #9C6510; text-transform: uppercase; letter-spacing: 0.6px;">${escapeHtml(t(locale, 'eyebrow'))}</p>
          <p style="margin: 0 0 20px; font-size: 22px; font-weight: 700; color: #231A12;">${escapeHtml(t(locale, 'title'))}</p>
          <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #231A12;">${escapeHtml(t(locale, 'intro', { org: org.name, date, card: cardLabel, exp }))}</p>
          <p style="margin: 0 0 28px; font-size: 14px; line-height: 1.6; color: #6E6151;">${escapeHtml(t(locale, 'action'))}</p>
          <p style="margin: 0 0 32px; text-align: center;">
            <a href="${APP_URL}/compte/facturation" style="display: inline-block; background: #A95C30; color: #fff; padding: 14px 28px; border-radius: 10px; font-weight: 700; text-decoration: none; font-size: 15px;">${escapeHtml(t(locale, 'cta'))}</a>
          </p>
          <div style="border-top: 1px solid #E6D8C2; padding-top: 20px;">
            <p style="margin: 0 0 8px; font-size: 14px; font-weight: 700; color: #231A12;">${escapeHtml(t(locale, 'helpTitle'))}</p>
            <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #6E6151;">${escapeHtml(t(locale, 'helpBody'))}</p>
            <p style="margin: 0; font-size: 14px; color: #231A12;">${escapeHtml(t(locale, 'signature'))}</p>
          </div>
        `,
          locale,
        );
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: 'Cantia <noreply@cantia.ch>', reply_to: 'info@cantia.ch', to: [email], subject: t(locale, 'subject'), html }),
        });
        if (!res.ok) {
          console.error('Resend error', res.status, await res.text());
          // Not sent: release the claim so tomorrow's run tries again.
          await admin.from('organizations').update({ card_expiring_email_for: org.card_expiring_email_for ?? null }).eq('id', org.id);
          continue;
        }
        results.push({ org: org.id, sent: true });
      } catch (e) {
        console.error('card-expiring', org.id, e);
      }
    }
    return json({ ok: true, dry_run: dryRun, results });
  } catch (err) {
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
