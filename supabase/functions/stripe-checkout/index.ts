import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@17.5.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    if (!stripeKey) {
      return json({ error: "Le paiement en ligne n'est pas encore configuré côté serveur." }, 500);
    }
    const stripe = new Stripe(stripeKey, { apiVersion: '2025-03-31.basil', httpClient: Stripe.createFetchHttpClient() });

    const { plan_id, success_url, cancel_url, billing_interval, promo_code } = await req.json();
    if (!plan_id) return json({ error: 'plan_id requis' }, 400);
    if (!success_url || !cancel_url) return json({ error: 'success_url et cancel_url requis' }, 400);
    // Back to Cantia only (no open redirect through the Stripe page).
    const ownUrl = (u: unknown) => {
      try {
        const h = new URL(String(u));
        return h.protocol === 'https:' ? h.hostname === 'cantia.ch' || h.hostname.endsWith('.cantia.ch') : h.protocol === 'cantia:' || h.protocol === 'exp:' || h.hostname === 'localhost';
      } catch {
        return false;
      }
    };
    if (!ownUrl(success_url) || !ownUrl(cancel_url)) return json({ error: 'URL de retour non autorisée' }, 400);
    const yearly = billing_interval === 'year';

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const admin = createClient(supabaseUrl, serviceKey);

    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Non authentifié' }, 401);

    const { data: membership } = await userClient
      .from('organization_members')
      .select('organization_id, role, locale, organizations(id, name, email, stripe_customer_id, stripe_subscription_id, trial_used)')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();

    if (!membership || !['owner', 'admin'].includes(membership.role)) {
      return json({ error: "Seul un propriétaire ou administrateur peut gérer l'abonnement." }, 403);
    }
    const org = membership.organizations as any;
    // The member's own personal UI locale (organization_members.locale, set
    // from raw_user_meta_data.locale at signup) — not organizations.locale,
    // which is the org's separate outgoing-document language and defaults
    // to 'fr' regardless of who's paying. Whoever is sitting at this
    // checkout should see Stripe's hosted page in the language they've been
    // using through onboarding, not the org's document language.
    const stripeLocale = membership.locale === 'de' ? 'de' : membership.locale === 'it' ? 'it' : 'fr';

    const { data: plan, error: planError } = await admin.from('plans').select('*').eq('id', plan_id).single();
    if (planError || !plan) return json({ error: 'Plan introuvable' }, 404);
    let priceId = yearly ? plan.stripe_price_id_yearly : plan.stripe_price_id;

    // Black Friday and similar price offers (price_offers): the plan's own
    // product at a lifetime price, only with the code of the offer page and
    // only while the offer runs. The time check is here, server-side; after
    // the end, the code is ignored and the normal price applies.
    const requestedCode = typeof promo_code === 'string' ? promo_code.trim().toUpperCase() : '';
    let priceOfferCode: string | null = null;
    if (requestedCode) {
      const nowIso = new Date().toISOString();
      const { data: priceOffer } = await admin
        .from('price_offers')
        .select('*')
        .eq('code', requestedCode)
        .eq('plan_id', plan.id)
        .lte('starts_at', nowIso)
        .gt('ends_at', nowIso)
        .maybeSingle();
      if (priceOffer) {
        priceId = yearly ? priceOffer.stripe_price_id_yearly : priceOffer.stripe_price_id;
        priceOfferCode = priceOffer.code;
      }
    }
    if (!priceId) {
      return json({ error: `Le plan "${plan.name}" n'est pas encore configuré pour le paiement en ligne.` }, 400);
    }

    // Already subscribed: change the plan on the existing subscription
    // instead of opening a new Checkout, which used to create a second
    // subscription next to the first one (both billed). Same billing
    // interval as today; Stripe prorates the difference on the next invoice.
    if (org.stripe_subscription_id) {
      const current = await stripe.subscriptions.retrieve(org.stripe_subscription_id);
      // Only a subscription in good standing is changed in place. A past_due
      // or unpaid one (access already cut) goes through a new Checkout, so
      // the customer pays and gets access back right away.
      if (['active', 'trialing'].includes(current.status)) {
        const item = current.items.data[0];
        const target = item.price.recurring?.interval === 'year' ? plan.stripe_price_id_yearly : plan.stripe_price_id;
        if (!target) return json({ error: `Le plan "${plan.name}" n'est pas encore configuré pour le paiement en ligne.` }, 400);
        if (item.price.id !== target) {
          await stripe.subscriptions.update(current.id, {
            items: [{ id: item.id, price: target }],
            proration_behavior: 'create_prorations',
            metadata: { ...current.metadata, organization_id: org.id, plan_id: plan.id },
          });
        }
        return json({ changed: true });
      }
    }

    let customerId = org.stripe_customer_id as string | null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        name: org.name,
        email: org.email ?? undefined,
        metadata: { organization_id: org.id },
      });
      customerId = customer.id;
      await admin.from('organizations').update({ stripe_customer_id: customerId }).eq('id', org.id);
    }

    // Every organization gets exactly one automatic 14-day trial, granted
    // the first time it ever completes a checkout — no promo code to type
    // in. trial_used is service-role-only (see
    // 20260828100000_lock_billing_and_ownership_columns.sql). It is flipped
    // in stripe-webhook, on customer.subscription.created with a trialing
    // status — i.e. once Stripe has actually created a subscription with a
    // trial attached — NOT here at session-creation time. This function
    // runs on every checkout attempt, including ones the customer abandons
    // without ever entering payment details; a Checkout Session that's
    // never completed never creates a Stripe subscription, so flipping the
    // flag here used to burn the org's one free trial on opening the page,
    // leaving a retry showing the full price due today with no trial at
    // all (see AC Service Sàrl, org 42f431a1-5dee-477a-b908-05035d350ae6,
    // 2026-09-21: trial_used=true but plan_id/stripe_subscription_id both
    // still null).
    //
    // ESSAI30 is a separate, manual 30-day trial for someone who was
    // personally given extra time — it works even if trial_used is already
    // true (that's the whole point: it's for people past their automatic
    // trial). It's real Stripe trial time (subscription_data.trial_period_days),
    // never a coupon/discount: a coupon can only discount money, so
    // "100% off the first invoice" was the previous (wrong) way this was
    // done — on a monthly plan that's roughly a free month, but on an
    // annual plan it wipes out the entire year instead of ~30 days. A
    // trial shifts the actual billing date by exactly 30 days regardless
    // of the plan's price or interval, then charges the real price.
    const promoCodeNormalized = typeof promo_code === 'string' ? promo_code.trim().toUpperCase() : '';
    const useEssai30 = promoCodeNormalized === 'ESSAI30';
    // A welcome code sent to a newly founded company (registry-outreach,
    // trial_offer_codes): its own trial length (90 days), one organization
    // only, valid until expires_at. Claimed by the first organization that
    // opens a checkout with it; redeemed in stripe-webhook once the trial
    // subscription really exists. An unknown, expired or someone else's
    // code is simply ignored (normal trial).
    let offerCode: string | null = null;
    let offerDays: number | null = null;
    if (priceOfferCode) {
      await admin.from('organizations').update({ promo_code_used: priceOfferCode }).eq('id', org.id);
    } else if (promoCodeNormalized && !useEssai30) {
      const { data: offer } = await admin
        .from('trial_offer_codes')
        .select('*')
        .eq('code', promoCodeNormalized)
        .maybeSingle();
      const usable = offer && offer.expires_at && new Date(offer.expires_at).getTime() > Date.now() && !offer.redeemed_at;
      if (usable && offer.multi_use === true) {
        // The public code of cantia.ch/nouvelle-entreprise: any new account,
        // only once per organization (not after a first trial).
        if (org.trial_used !== true) {
          offerCode = offer.code;
          offerDays = offer.trial_days;
        }
      } else if (usable && offer.organization_id === org.id) {
        offerCode = offer.code;
        offerDays = offer.trial_days;
      } else if (usable && !offer.organization_id) {
        const { data: claimed } = await admin
          .from('trial_offer_codes')
          .update({ organization_id: org.id, claimed_at: new Date().toISOString() })
          .eq('code', offer.code)
          .is('organization_id', null)
          .select('code');
        if (claimed && claimed.length > 0) {
          offerCode = offer.code;
          offerDays = offer.trial_days;
        }
      }
      if (offerCode) await admin.from('organizations').update({ promo_code_used: offerCode }).eq('id', org.id);
    }
    // A price offer (Black Friday) is paid at once, monthly or yearly: no
    // trial. The offer has its own 14-day money-back guarantee instead
    // (conditions générales), handled as a refund. Every other checkout
    // keeps its trial.
    const trialDays = priceOfferCode ? null : offerDays ?? (useEssai30 ? 30 : org.trial_used !== true ? 14 : null);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: org.id,
      metadata: { organization_id: org.id, plan_id: plan.id },
      subscription_data: {
        metadata: {
          organization_id: org.id,
          plan_id: plan.id,
          ...(offerCode ? { offer_code: offerCode } : {}),
          ...(priceOfferCode ? { price_offer: priceOfferCode } : {}),
        },
        ...(trialDays !== null ? { trial_period_days: trialDays } : {}),
      },
      success_url,
      cancel_url,
      // With a free trial, a line under the pay button: nothing charged
      // today, cancel in two clicks, refund if forgotten (same promise as
      // components/TrialCardNote.tsx and the FAQ).
      ...(trialDays !== null ? { custom_text: { submit: { message: trialNote(stripeLocale, trialDays) } } } : {}),
      // An offer price is already the discount: no promotion code on top.
      allow_promotion_codes: !priceOfferCode,
      locale: stripeLocale,
      // The account has Managed Payments on by default, which requires every
      // line item's product to carry a Managed-Payments-eligible tax code.
      // Our products are intentionally "Nontaxable" (Bastien isn't VAT-
      // registered and must not charge VAT), which Managed Payments rejects
      // outright — so it's turned off per-session instead of hunting for a
      // "taxable" code that would risk Stripe Tax adding VAT back.
      // @ts-expect-error managed_payments isn't in the stripe-node 17.5.0 typings yet, but Stripe's own error response names this exact parameter.
      managed_payments: { enabled: false },
    });

    return json({ url: session.url });
  } catch (err) {
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

function trialNote(locale: string, days: number): string {
  if (locale === 'de') return `Heute wird nichts belastet. Ihre ${days} Tage Testphase sind kostenlos und mit zwei Klicks in Ihrem Cantia-Konto kündbar. Vergessen zu kündigen? Schreiben Sie an info@cantia.ch, wir erstatten den ganzen Betrag.`;
  if (locale === 'it') return `Oggi non viene addebitato nulla. I vostri ${days} giorni di prova sono gratuiti e si disdicono in due clic dal vostro account Cantia. Dimenticato di disdire? Scrivete a info@cantia.ch, vi rimborsiamo l’intero importo.`;
  return `Rien n’est débité aujourd’hui. Vos ${days} jours d’essai sont gratuits et résiliables en deux clics depuis votre compte Cantia. Oublié d’annuler ? Écrivez à info@cantia.ch, nous vous remboursons entièrement.`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
