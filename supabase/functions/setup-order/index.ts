import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@17.5.0';

// Mise en route (docs/mise-en-route.md): one-time setup services.
//
// Actions:
// - quote (signed-in owner/admin): prices for this organization (CHF 99
//   instead of 149 for Démarrage with an active yearly plan, CHF 499 instead
//   of 590 for Clé en main until the launch end date) and whether each
//   offer is full.
// - checkout (owner/admin): creates the order and a one-time Stripe
//   Checkout. The price is computed here, never taken from the client, and
//   matched to the Stripe price with lookup key setup_<offer>_<reason>
//   (inline price_data if that price is missing).
// - waitlist (signed-in): leaves an e-mail when an offer is full.
// - intake_sent (owner/admin): tells Cantia the form was sent (the form
//   itself goes through the submit_setup_intake RPC).
// - deliver (platform admin): marks the order delivered and e-mails the
//   customer.
// - paid (internal, X-Dispatch-Secret, from stripe-webhook): e-mails the
//   customer and Cantia once the payment is confirmed.
//
// Self-contained (no ../_shared import): the deploy tool cannot resolve them.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const APP_URL = 'https://app.cantia.ch';
const CANTIA_INBOX = 'info@cantia.ch';

type Offer = 'demarrage' | 'cle_en_main';
type Locale = 'fr' | 'de' | 'it';

const PRICES = { demarrage: { standard: 149, annual: 99 }, cle_en_main: { standard: 590, launch: 499 } };

const NAMES: Record<Offer, Record<Locale, string>> = {
  demarrage: { fr: 'Mise en route Démarrage', de: 'Einrichtung Start', it: 'Avvio Base' },
  cle_en_main: { fr: 'Mise en route Clé en main', de: 'Einrichtung Rundum', it: 'Avvio Chiavi in mano' },
};

const DESCRIPTIONS: Record<Offer, Record<Locale, string>> = {
  demarrage: {
    fr: 'Configuration, modèles de documents et import de vos clients (jusqu’à 500). Prête en 3 jours ouvrés.',
    de: 'Einrichtung, Dokumentvorlagen und Import Ihrer Kunden (bis 500). Bereit in 3 Arbeitstagen.',
    it: 'Configurazione, modelli di documenti e importazione dei clienti (fino a 500). Pronto in 3 giorni lavorativi.',
  },
  cle_en_main: {
    fr: 'Configuration complète, clients, fournisseurs, catalogue, équipe et documents ouverts. Prête en 10 jours ouvrés.',
    de: 'Vollständige Einrichtung, Kunden, Lieferanten, Katalog, Team und offene Dokumente. Bereit in 10 Arbeitstagen.',
    it: 'Configurazione completa, clienti, fornitori, catalogo, squadra e documenti aperti. Pronto in 10 giorni lavorativi.',
  },
};

function isOffer(v: unknown): v is Offer {
  return v === 'demarrage' || v === 'cle_en_main';
}

function zurichToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');

    // Internal call from stripe-webhook.
    if (action === 'paid') {
      const secret = Deno.env.get('DISPATCH_SECRET');
      if (!secret || req.headers.get('x-dispatch-secret') !== secret) return json({ error: 'unauthorized' }, 401);
      await sendPaidEmails(admin, String(body.order_id ?? ''));
      return json({ ok: true });
    }

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Non authentifié' }, 401);

    if (action === 'deliver') {
      const { data: isAdmin } = await userClient.rpc('is_platform_admin');
      if (isAdmin !== true) return json({ error: 'Accès refusé' }, 403);
      const orderId = String(body.order_id ?? '');
      const { data: order } = await admin.from('setup_orders').select('*').eq('id', orderId).maybeSingle();
      if (!order) return json({ error: 'Commande introuvable' }, 404);
      if (!['paid', 'info_received', 'in_progress', 'review'].includes(order.status)) return json({ error: 'Cette commande ne peut pas être livrée.' }, 400);
      await admin.from('setup_orders').update({ status: 'delivered', delivered_at: new Date().toISOString() }).eq('id', orderId);
      // Delivery closes the access the customer granted (setup-work).
      await admin.from('setup_access_grants').update({ revoked_at: new Date().toISOString(), revoked_reason: 'delivered' }).eq('organization_id', order.organization_id).is('revoked_at', null);
      await logAction(admin, order, user.id, 'cantia', 'delivered', 'Mise en route livrée, accès de Cantia fermé');
      await sendCustomerEmail(admin, order, 'delivered');
      return json({ ok: true });
    }

    const { data: membership } = await userClient
      .from('organization_members')
      .select('organization_id, role, locale, organizations(id, name, email, stripe_customer_id, stripe_subscription_id, trial_used)')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();
    if (!membership) return json({ error: 'Entreprise introuvable' }, 404);
    // deno-lint-ignore no-explicit-any
    const org = membership.organizations as any;
    const locale: Locale = membership.locale === 'de' ? 'de' : membership.locale === 'it' ? 'it' : 'fr';

    if (action === 'waitlist') {
      const offer = body.offer;
      const email = String(body.email ?? user.email ?? '').trim().slice(0, 320);
      if (!isOffer(offer) || !email.includes('@')) return json({ error: 'Données invalides' }, 400);
      await admin.from('setup_waitlist').insert({ organization_id: org.id, email, offer });
      await sendInternal(`Liste d’attente : ${NAMES[offer].fr}`, `${escapeHtml(org.name)} (${escapeHtml(email)}) attend une place pour la ${escapeHtml(NAMES[offer].fr)}.`);
      return json({ ok: true });
    }

    if (!['owner', 'admin'].includes(membership.role)) {
      return json({ error: 'Seul un propriétaire ou administrateur peut commander une mise en route.' }, 403);
    }

    if (action === 'intake_sent') {
      const { data: order } = await admin.from('setup_orders').select('*').eq('id', String(body.order_id ?? '')).eq('organization_id', org.id).maybeSingle();
      if (order && order.status === 'info_received') {
        await logAction(admin, order, user.id, 'client', 'intake_sent', 'Formulaire et fichiers envoyés à Cantia');
        await sendInternal(
          `Informations reçues : ${org.name}`,
          `${escapeHtml(org.name)} a envoyé le formulaire de sa ${escapeHtml(NAMES[order.offer as Offer].fr)}. Tout est dans le back-office, page Mises en route.`,
        );
      }
      return json({ ok: true });
    }

    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: '2025-03-31.basil', httpClient: Stripe.createFetchHttpClient() }) : null;

    const { data: settings } = await admin.from('setup_settings').select('*').maybeSingle();
    const { data: counts } = await admin.rpc('setup_orders_in_progress');
    const inProgress = (offer: Offer) => Number((counts ?? []).find((c: { offer: string }) => c.offer === offer)?.n ?? 0);
    const isFull = (offer: Offer) =>
      !settings?.open || inProgress(offer) >= Number(offer === 'demarrage' ? settings?.max_demarrage ?? 0 : settings?.max_cle_en_main ?? 0);

    // Yearly plan: read from Stripe (the organization row does not store
    // the billing interval). Trialing counts: the refund rule covers the rest.
    let annual = false;
    if (stripe && org.stripe_subscription_id) {
      try {
        const sub = await stripe.subscriptions.retrieve(org.stripe_subscription_id);
        annual = ['active', 'trialing', 'past_due'].includes(sub.status) && sub.items.data.some((i) => i.price.recurring?.interval === 'year');
      } catch (err) {
        console.error('subscription lookup failed', err);
      }
    }
    const launch = settings?.launch_price_until ? zurichToday() <= String(settings.launch_price_until) : false;
    const priceOf = (offer: Offer) =>
      offer === 'demarrage'
        ? { amount: annual ? PRICES.demarrage.annual : PRICES.demarrage.standard, standard: PRICES.demarrage.standard, reason: annual ? 'annual' : 'standard' }
        : { amount: launch ? PRICES.cle_en_main.launch : PRICES.cle_en_main.standard, standard: PRICES.cle_en_main.standard, reason: launch ? 'launch' : 'standard' };

    if (action === 'quote') {
      return json({
        annual,
        launch_until: settings?.launch_price_until ?? null,
        offers: (['demarrage', 'cle_en_main'] as Offer[]).map((offer) => ({ offer, ...priceOf(offer), full: isFull(offer) })),
      });
    }

    if (action === 'checkout') {
      if (!stripe) return json({ error: "Le paiement en ligne n'est pas encore configuré côté serveur." }, 500);
      const offer = body.offer;
      if (!isOffer(offer)) return json({ error: 'Offre inconnue' }, 400);
      const ownUrl = (u: unknown) => {
        try {
          const h = new URL(String(u));
          return h.protocol === 'https:' ? h.hostname === 'cantia.ch' || h.hostname.endsWith('.cantia.ch') : h.protocol === 'cantia:' || h.protocol === 'exp:' || h.hostname === 'localhost';
        } catch {
          return false;
        }
      };
      if (!ownUrl(body.success_url) || !ownUrl(body.cancel_url)) return json({ error: 'URL de retour non autorisée' }, 400);
      if (isFull(offer)) return json({ error: 'full' }, 409);

      const price = priceOf(offer);
      let customerId = org.stripe_customer_id as string | null;
      if (!customerId) {
        const customer = await stripe.customers.create({ name: org.name, email: org.email ?? user.email ?? undefined, metadata: { organization_id: org.id } });
        customerId = customer.id;
        await admin.from('organizations').update({ stripe_customer_id: customerId }).eq('id', org.id);
      }

      const { data: order, error: orderError } = await admin
        .from('setup_orders')
        .insert({ organization_id: org.id, offer, amount_chf: price.amount, price_reason: price.reason, locale, created_by: user.id })
        .select('id')
        .single();
      if (orderError || !order) throw orderError ?? new Error('order insert failed');

      const meta = { kind: 'setup_order', order_id: order.id, organization_id: org.id, offer };
      // The Stripe prices created for the two products (lookup keys
      // setup_<offer>_<reason>), so sales show per product in Stripe. If one
      // is missing or no longer matches the amount, fall back to an inline
      // price: a payment never fails for a Stripe catalogue change.
      let stripePrice: string | null = null;
      try {
        const found = await stripe.prices.list({ lookup_keys: [`setup_${offer}_${price.reason}`], active: true, limit: 1 });
        const p = found.data[0];
        if (p && p.currency === 'chf' && p.unit_amount === Math.round(price.amount * 100)) stripePrice = p.id;
      } catch (err) {
        console.error('price lookup failed', err);
      }
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer: customerId,
        client_reference_id: org.id,
        line_items: [
          stripePrice
            ? { quantity: 1, price: stripePrice }
            : {
                quantity: 1,
                price_data: {
                  currency: 'chf',
                  unit_amount: Math.round(price.amount * 100),
                  product_data: { name: NAMES[offer][locale], description: DESCRIPTIONS[offer][locale] },
                },
              },
        ],
        metadata: meta,
        payment_intent_data: { metadata: meta, description: NAMES[offer].fr },
        // The developer access code (admin_secrets, Abonnements) is typed on
        // the Stripe page; a 100 % code makes the order free.
        allow_promotion_codes: true,
        invoice_creation: { enabled: true, invoice_data: { metadata: meta } },
        success_url: String(body.success_url),
        cancel_url: String(body.cancel_url),
        locale,
        // Same as stripe-checkout: Managed Payments needs tax codes on every
        // product, and Cantia charges no VAT (not registered).
        // @ts-expect-error managed_payments isn't in the stripe-node 17.5.0 typings yet.
        managed_payments: { enabled: false },
      });
      await admin.from('setup_orders').update({ stripe_session_id: session.id }).eq('id', order.id);
      return json({ url: session.url });
    }

    return json({ error: 'Action inconnue' }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

const EMAIL = {
  paidSubject: {
    fr: 'Votre mise en route Cantia : à vous de jouer',
    de: 'Ihre Cantia-Einrichtung: Jetzt sind Sie dran',
    it: 'Il vostro avvio Cantia: tocca a voi',
  },
  paidTitle: { fr: 'Merci, votre commande est confirmée', de: 'Danke, Ihre Bestellung ist bestätigt', it: 'Grazie, il vostro ordine è confermato' },
  paidBody: {
    fr: 'Nous avons bien reçu le paiement de votre {offer}. Pour que nous puissions commencer, remplissez le formulaire et déposez vos fichiers (liste de clients, modèles de documents…) dans Cantia, sous Compte › Mise en route. Le délai commence dès que tout est envoyé.',
    de: 'Wir haben die Zahlung Ihrer {offer} erhalten. Damit wir beginnen können, füllen Sie das Formular aus und laden Sie Ihre Dateien (Kundenliste, Dokumentvorlagen…) in Cantia hoch, unter Konto › Einrichtung. Die Frist beginnt, sobald alles gesendet ist.',
    it: 'Abbiamo ricevuto il pagamento del vostro {offer}. Per poter iniziare, compilate il modulo e caricate i vostri file (elenco clienti, modelli di documenti…) in Cantia, sotto Account › Avvio. Il termine decorre da quando tutto è stato inviato.',
  },
  paidCta: { fr: 'Remplir le formulaire', de: 'Formular ausfüllen', it: 'Compilare il modulo' },
  deliveredSubject: { fr: 'Votre Cantia est prêt', de: 'Ihr Cantia ist bereit', it: 'Il vostro Cantia è pronto' },
  deliveredTitle: { fr: 'Votre Cantia est prêt', de: 'Ihr Cantia ist bereit', it: 'Il vostro Cantia è pronto' },
  deliveredBody: {
    fr: 'Votre {offer} est terminée : vos réglages, vos documents et vos données sont en place. Le récapitulatif de ce qui a été fait se trouve dans Cantia, sous Compte › Mise en route. Une question ou une correction ? Répondez simplement à ce message.',
    de: 'Ihre {offer} ist abgeschlossen: Einstellungen, Dokumente und Daten sind bereit. Die Übersicht finden Sie in Cantia unter Konto › Einrichtung. Eine Frage oder eine Korrektur? Antworten Sie einfach auf diese Nachricht.',
    it: 'Il vostro {offer} è terminato: impostazioni, documenti e dati sono pronti. Il riepilogo si trova in Cantia, sotto Account › Avvio. Una domanda o una correzione? Rispondete semplicemente a questo messaggio.',
  },
  deliveredCta: { fr: 'Ouvrir Cantia', de: 'Cantia öffnen', it: 'Aprire Cantia' },
  tagline: { fr: 'Cantia · Logiciel de gestion suisse', de: 'Cantia · Schweizer Verwaltungssoftware', it: 'Cantia · Software gestionale svizzero' },
} as const;

// deno-lint-ignore no-explicit-any
async function sendPaidEmails(admin: any, orderId: string) {
  const { data: order } = await admin.from('setup_orders').select('*').eq('id', orderId).maybeSingle();
  if (!order) return;
  await logAction(admin, order, null, 'cantia', 'paid', `Paiement reçu (CHF ${Number(order.amount_chf).toFixed(2)})`);
  await sendCustomerEmail(admin, order, 'paid');
  const { data: org } = await admin.from('organizations').select('name').eq('id', order.organization_id).maybeSingle();
  await sendInternal(
    `Nouvelle mise en route : ${org?.name ?? ''}`,
    `${escapeHtml(org?.name ?? '')} a payé une ${escapeHtml(NAMES[order.offer as Offer].fr)} (CHF ${Number(order.amount_chf).toFixed(2)}). Le délai commence quand le client a envoyé son formulaire.`,
  );
}

// The journal the customer reads (setup_actions, see setup-work).
// deno-lint-ignore no-explicit-any
async function logAction(admin: any, order: any, actorId: string | null, actor: 'cantia' | 'client', action: string, summary: string) {
  const { error } = await admin.from('setup_actions').insert({ organization_id: order.organization_id, order_id: order.id, actor_id: actorId, actor, action, summary });
  if (error) console.error('setup_actions insert failed', error);
}

// deno-lint-ignore no-explicit-any
async function sendCustomerEmail(admin: any, order: any, kind: 'paid' | 'delivered') {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return;
  let email: string | null = null;
  if (order.created_by) {
    const { data } = await admin.auth.admin.getUserById(order.created_by);
    email = data?.user?.email ?? null;
  }
  if (!email) {
    const { data: owner } = await admin.from('organization_members').select('user_id').eq('organization_id', order.organization_id).eq('role', 'owner').maybeSingle();
    if (owner) email = (await admin.auth.admin.getUserById(owner.user_id)).data?.user?.email ?? null;
  }
  if (!email) return;
  const locale: Locale = order.locale === 'de' ? 'de' : order.locale === 'it' ? 'it' : 'fr';
  const offer = NAMES[order.offer as Offer][locale];
  const title = kind === 'paid' ? EMAIL.paidTitle[locale] : EMAIL.deliveredTitle[locale];
  const text = (kind === 'paid' ? EMAIL.paidBody[locale] : EMAIL.deliveredBody[locale]).replace('{offer}', offer);
  const cta = kind === 'paid' ? EMAIL.paidCta[locale] : EMAIL.deliveredCta[locale];
  const html = shell(
    `<p style="margin:0 0 20px;font-size:22px;font-weight:700;color:#231A12;">${escapeHtml(title)}</p>
     <p style="margin:0 0 28px;font-size:15px;line-height:1.6;color:#231A12;">${escapeHtml(text)}</p>
     <p style="margin:0;text-align:center;"><a href="${APP_URL}/compte/mise-en-route?locale=${locale}" style="display:inline-block;background:#A95C30;color:#fff;padding:14px 28px;border-radius:10px;font-weight:700;text-decoration:none;font-size:15px;">${escapeHtml(cta)}</a></p>`,
    locale,
  );
  await sendResend(apiKey, { from: 'Cantia <info@cantia.ch>', replyTo: CANTIA_INBOX, to: [email], subject: kind === 'paid' ? EMAIL.paidSubject[locale] : EMAIL.deliveredSubject[locale], html });
}

async function sendInternal(subject: string, htmlText: string) {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return;
  await sendResend(apiKey, {
    from: 'Cantia <noreply@cantia.ch>',
    to: [CANTIA_INBOX],
    subject,
    html: shell(`<p style="margin:0;font-size:15px;line-height:1.6;color:#231A12;">${htmlText}</p>`, 'fr'),
  });
}

function shell(bodyHtml: string, locale: Locale): string {
  const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  return `<div style="background:#F7F1E6;padding:40px 20px;font-family:${font};">
    <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #E6D8C2;overflow:hidden;">
      <div style="padding:24px 32px;background:#16120E;" bgcolor="#16120E"><img src="https://krijilwxhdlzflvnvrtl.supabase.co/storage/v1/object/public/brand/email/logo-on-dark-v1.png" width="170" height="32" alt="Cantia" style="display:block;border:0;height:32px;width:170px;" /></div>
      <div style="padding:32px;">${bodyHtml}</div>
    </div>
    <p style="max-width:480px;margin:20px auto 0;text-align:center;font-size:12px;color:#6E6151;line-height:1.6;">${escapeHtml(EMAIL.tagline[locale])}<br/><a href="https://cantia.ch" style="color:#A95C30;text-decoration:none;font-weight:600;">cantia.ch</a></p>
  </div>`;
}

async function sendResend(apiKey: string, p: { from: string; replyTo?: string; to: string[]; subject: string; html: string }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: p.from, to: p.to, reply_to: p.replyTo, subject: p.subject, html: p.html }),
  });
  if (!res.ok) console.error('Resend error', res.status, await res.text());
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
