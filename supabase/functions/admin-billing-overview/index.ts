import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@17.5.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Platform-admin-only view into real Stripe billing state: whether an org
// actually has a card on file, what they'll really be charged next (after
// any trial/discount, via Stripe's own upcoming-invoice computation rather
// than a locally-guessed number), and aggregate MRR/CA/plan/promo-code
// stats built from the same real data. Never exposes STRIPE_SECRET_KEY or
// raw Stripe objects to the client — only the derived fields below.
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    if (!stripeKey) return json({ error: "Stripe n'est pas configuré côté serveur." }, 500);
    const stripe = new Stripe(stripeKey, { apiVersion: '2025-03-31.basil', httpClient: Stripe.createFetchHttpClient() });

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const admin = createClient(supabaseUrl, serviceKey);

    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Non authentifié' }, 401);

    const { data: isAdmin } = await userClient.rpc('is_platform_admin');
    if (!isAdmin) return json({ error: 'Accès refusé : réservé aux administrateurs de la plateforme.' }, 403);

    const { action, organization_ids, organization_id } = await req.json();

    // A genuine 30-day trial granted directly on an existing customer's
    // Stripe subscription — not a coupon, not a code typed anywhere. The
    // previous "essai-30-jours" coupon (100% off the first invoice) looked
    // like a 30-day trial on a monthly plan but wiped out an entire annual
    // invoice instead, because a coupon discounts money, not time. Setting
    // trial_end directly is the only mechanism that shifts the actual
    // billing date by exactly 30 days regardless of the plan's price or
    // interval, then bills the real price when it lapses.
    if (action === 'grant_trial') {
      if (!organization_id) return json({ error: 'organization_id requis' }, 400);
      const { data: org } = await admin
        .from('organizations')
        .select('id, stripe_subscription_id')
        .eq('id', organization_id)
        .single();
      if (!org?.stripe_subscription_id) {
        return json({ error: "Cette entreprise n'a pas d'abonnement Stripe actif." }, 400);
      }
      const trialEndTs = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
      try {
        await stripe.subscriptions.update(org.stripe_subscription_id, {
          trial_end: trialEndTs,
          proration_behavior: 'none',
        });
      } catch (err) {
        return json({ error: String(err instanceof Error ? err.message : err) }, 500);
      }
      return json({ trial_end: new Date(trialEndTs * 1000).toISOString() });
    }

    if (action === 'org_billing') {
      if (!Array.isArray(organization_ids) || organization_ids.length === 0) {
        return json({ error: 'organization_ids requis' }, 400);
      }
      const { data: orgs } = await admin
        .from('organizations')
        .select('id, stripe_customer_id, stripe_subscription_id')
        .in('id', organization_ids as string[]);

      const statuses: Record<string, unknown> = {};
      await Promise.all(
        (orgs ?? []).map(async (org) => {
          statuses[org.id] = await getOrgBilling(stripe, org.stripe_customer_id, org.stripe_subscription_id);
        }),
      );
      return json({ statuses });
    }

    if (action === 'overview') {
      return json(await getRevenueOverview(stripe, admin));
    }

    return json({ error: 'action inconnue' }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

async function getOrgBilling(stripe: Stripe, customerId: string | null, subscriptionId: string | null) {
  const empty = {
    has_payment_method: false,
    payment_method_type: null as string | null,
    payment_method_wallet: null as string | null,
    payment_method_source: null as PaymentMethodSource | null,
    payment_method_is_default: false,
    payment_methods_count: 0,
    card_brand: null as string | null,
    card_last4: null as string | null,
    card_exp_month: null as number | null,
    card_exp_year: null as number | null,
    subscription_status: null as string | null,
    cancel_at_period_end: false,
    cancel_at: null as string | null,
    trial_end_without_payment_method: null as string | null,
    checkout_payment_method_collection: null as string | null,
    next_invoice_amount_chf: null as number | null,
    next_invoice_date: null as string | null,
    will_be_charged: false,
  };
  if (!customerId) return empty;

  let subscription: Stripe.Subscription | null = null;
  if (subscriptionId) {
    try {
      subscription = await stripe.subscriptions.retrieve(subscriptionId, { expand: ['default_payment_method', 'default_source'] });
    } catch {
      subscription = null;
    }
  }

  let customer: Stripe.Customer | null = null;
  try {
    const c = await stripe.customers.retrieve(customerId, { expand: ['invoice_settings.default_payment_method', 'default_source'] });
    if (!('deleted' in c) || !c.deleted) customer = c as Stripe.Customer;
  } catch {
    // customer lookup failed — the subscription alone still says a lot
  }

  // Every way a payment method can exist on a Stripe customer, of ANY type
  // (card, Link, Apple/Google Pay — which are cards with a wallet — TWINT,
  // PayPal, SEPA…), not just 'card' and 'link'. listPaymentMethods without a
  // type returns all of them.
  let attached: Stripe.PaymentMethod[] = [];
  try {
    const list = await stripe.customers.listPaymentMethods(customerId, { limit: 20 });
    attached = list.data;
  } catch {
    // leave empty
  }

  // Which one Stripe will actually charge, in Stripe's own order: the
  // subscription's default, then the customer's invoice default, then a
  // legacy default source. A method that is merely attached, with no default
  // pointing at it, is NOT used automatically when the trial ends.
  let pm: Stripe.PaymentMethod | null = null;
  let legacySource: { type: string; brand?: string; last4?: string; exp_month?: number; exp_year?: number } | null = null;
  let source: PaymentMethodSource | null = null;

  const spm = subscription?.default_payment_method;
  const cpm = customer?.invoice_settings?.default_payment_method;
  const ssrc = subscription?.default_source;
  const csrc = customer?.default_source;
  if (spm && typeof spm !== 'string') {
    pm = spm;
    source = 'subscription';
  } else if (ssrc && typeof ssrc !== 'string') {
    legacySource = describeSource(ssrc);
    source = 'subscription';
  } else if (cpm && typeof cpm !== 'string') {
    pm = cpm;
    source = 'customer_default';
  } else if (csrc && typeof csrc !== 'string') {
    legacySource = describeSource(csrc);
    source = 'customer_default';
  } else if (attached[0]) {
    pm = attached[0];
    source = 'attached_not_default';
  }

  const isDefault = source === 'subscription' || source === 'customer_default';
  const status = subscription?.status ?? null;
  const live = !!subscription && ['active', 'trialing', 'past_due'].includes(subscription.status);

  // Without a default method, say how this subscription was created: a
  // Checkout session with payment_method_collection 'if_required' lets a
  // trial start with nothing on file.
  let checkoutCollection: string | null = null;
  if (!isDefault && subscriptionId) {
    try {
      const sessions = await stripe.checkout.sessions.list({ subscription: subscriptionId, limit: 1 });
      checkoutCollection = sessions.data[0]?.payment_method_collection ?? null;
    } catch {
      // not created through Checkout, or lookup refused
    }
  }

  let nextInvoiceAmountChf: number | null = null;
  let nextInvoiceDate: string | null = null;
  if (subscription && live) {
    try {
      const upcoming = await stripe.invoices.retrieveUpcoming({ customer: customerId, subscription: subscription.id });
      nextInvoiceAmountChf = upcoming.amount_due / 100;
      const periodEnd = subscription.trial_end ?? subscription.current_period_end;
      nextInvoiceDate = periodEnd ? new Date(periodEnd * 1000).toISOString() : null;
    } catch {
      // nothing upcoming (e.g. subscription ending, no further cycles)
    }
  }

  const card = pm?.card ?? null;
  return {
    has_payment_method: !!pm || !!legacySource,
    payment_method_type: pm?.type ?? legacySource?.type ?? null,
    payment_method_wallet: card?.wallet?.type ?? null,
    payment_method_source: source,
    payment_method_is_default: isDefault,
    payment_methods_count: attached.length,
    card_brand: card?.brand ?? legacySource?.brand ?? null,
    card_last4: card?.last4 ?? legacySource?.last4 ?? null,
    card_exp_month: card?.exp_month ?? legacySource?.exp_month ?? null,
    card_exp_year: card?.exp_year ?? legacySource?.exp_year ?? null,
    subscription_status: status,
    cancel_at_period_end: subscription?.cancel_at_period_end ?? false,
    cancel_at: subscription?.cancel_at ? new Date(subscription.cancel_at * 1000).toISOString() : null,
    trial_end_without_payment_method: subscription?.trial_settings?.end_behavior?.missing_payment_method ?? null,
    checkout_payment_method_collection: checkoutCollection,
    next_invoice_amount_chf: nextInvoiceAmountChf,
    next_invoice_date: nextInvoiceDate,
    will_be_charged: isDefault && live && !subscription?.cancel_at_period_end && !subscription?.cancel_at,
  };
}

type PaymentMethodSource = 'subscription' | 'customer_default' | 'attached_not_default';

// Legacy Sources/Cards API objects (pre-PaymentMethods integrations).
// deno-lint-ignore no-explicit-any
function describeSource(src: any) {
  if (src?.object === 'card') {
    return { type: 'card', brand: String(src.brand ?? '').toLowerCase() || undefined, last4: src.last4, exp_month: src.exp_month, exp_year: src.exp_year };
  }
  return { type: String(src?.type ?? src?.object ?? 'source') };
}

// A subscription with a 100%-off coupon attached — like the historical
// "BASTIEN" lifetime-free grants — will never generate real revenue, no
// matter what its price object says. Stripe represents this two ways
// depending on API era: the legacy singular `discount` field, and the
// newer `discounts` array (multiple stackable discounts) — check both
// rather than assuming one is populated. Returns the coupon's display
// name/id when a full discount is found, else null.
// Remaining share of the price after the subscription's discounts.
function remainingShare(sub: Stripe.Subscription, unit: number): number {
  // deno-lint-ignore no-explicit-any
  const list: any[] = [(sub as any).discount, ...(((sub as any).discounts ?? []) as any[])].filter((d) => d && typeof d !== 'string');
  let factor = 1;
  const seen = new Set<string>();
  for (const d of list) {
    const coupon = d.coupon ?? d.source?.coupon;
    if (!coupon || seen.has(d.id ?? coupon.id)) continue;
    seen.add(d.id ?? coupon.id);
    if (coupon.percent_off) factor *= 1 - coupon.percent_off / 100;
    else if (coupon.amount_off && unit > 0) factor *= Math.max(0, 1 - coupon.amount_off / 100 / unit);
  }
  return factor;
}

function findFreeForeverCoupon(sub: Stripe.Subscription): string | null {
  const candidates: (Stripe.Discount | null | undefined)[] = [sub.discount];
  const arr = (sub as unknown as { discounts?: (Stripe.Discount | string)[] }).discounts;
  if (Array.isArray(arr)) {
    for (const d of arr) if (d && typeof d !== 'string') candidates.push(d);
  }
  for (const d of candidates) {
    if (d?.coupon?.percent_off === 100) return d.coupon.name || d.coupon.id;
  }
  return null;
}

function dayKey(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
}

// Stripe API 2025-03-31.basil no longer returns Invoice.charge / Invoice.
// payment_intent (both quietly undefined, not just unexpanded) — the real
// linkage now lives in Invoice.payments[].payment.payment_intent (a plain
// id string; expanding straight through to the balance_transaction from the
// invoices.list call exceeds Stripe's 4-level expand depth cap). So this
// does one extra retrieve per payment_intent to read its latest_charge's
// balance_transaction — the only place the real processing fee lives.
async function getInvoiceFeeChf(stripe: Stripe, inv: Stripe.Invoice): Promise<number> {
  const paymentsList = (inv as unknown as {
    payments?: { data?: { payment?: { type?: string; payment_intent?: string | Stripe.PaymentIntent | null } }[] } | null;
  }).payments;
  const entries = paymentsList?.data ?? [];
  let feeChf = 0;
  for (const entry of entries) {
    const pi = entry.payment?.payment_intent;
    if (!pi) continue;
    const piId = typeof pi === 'string' ? pi : pi.id;
    try {
      const full = await stripe.paymentIntents.retrieve(piId, { expand: ['latest_charge.balance_transaction'] });
      const charge = full.latest_charge;
      if (charge && typeof charge === 'object') {
        const bt = charge.balance_transaction;
        if (bt && typeof bt === 'object') {
          feeChf += (bt.fee ?? 0) / 100;
        } else {
          console.error('balance_transaction not expanded for payment_intent', piId);
        }
      } else {
        console.error('payment_intent has no expandable latest_charge', piId);
      }
    } catch (err) {
      console.error('failed to resolve fee for payment_intent', piId, err);
    }
  }
  return feeChf;
}

// deno-lint-ignore no-explicit-any
async function getRevenueOverview(stripe: Stripe, admin: any) {
  const [{ data: orgs }, { data: plans }] = await Promise.all([
    admin
      .from('organizations')
      .select('id, name, plan_id, subscription_status, stripe_customer_id, stripe_subscription_id, promo_code_used, is_complimentary')
      .eq('is_internal', false)
      .not('stripe_subscription_id', 'is', null),
    admin.from('plans').select('id, name, stripe_price_id, stripe_price_id_yearly'),
  ]);

  const priceToPlan = new Map<string, { id: string; name: string }>();
  for (const p of plans ?? []) {
    if (p.stripe_price_id) priceToPlan.set(p.stripe_price_id, { id: p.id, name: p.name });
    if (p.stripe_price_id_yearly) priceToPlan.set(p.stripe_price_id_yearly, { id: p.id, name: p.name });
  }
  // Offer prices (Black Friday…): the same plan, named with the offer.
  const { data: offers } = await admin.from('price_offers').select('code, plan_id, stripe_price_id, stripe_price_id_yearly');
  for (const o of offers ?? []) {
    const base = (plans ?? []).find((p: { id: string }) => p.id === o.plan_id);
    const entry = { id: o.plan_id, name: `${base?.name ?? o.plan_id} (${o.code})` };
    priceToPlan.set(o.stripe_price_id, entry);
    priceToPlan.set(o.stripe_price_id_yearly, entry);
  }

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const monthStartTs = Math.floor(monthStart.getTime() / 1000);

  let mrrActiveChf = 0;
  let mrrTrialingChf = 0;
  let newMrrThisMonthChf = 0;
  let activeCount = 0;
  let trialingCount = 0;
  let complimentaryCount = 0;
  // Split so the dashboard can compute an honest "% of everything still
  // alive that's already leaving" without double-counting: an active org
  // flagged cancel_at_period_end is already inside activeCount, so only
  // the trialing half needs adding back to get the true alive population.
  let activeCancellingCount = 0;
  let trialingCancellingCount = 0;
  const complimentaryAccounts: { id: string; name: string; code: string }[] = [];
  const byPlan = new Map<string, { plan_id: string; plan_name: string; active_count: number; trialing_count: number; mrr_chf: number }>();
  // Every day an active (non-trialing, non-complimentary) subscription
  // started, +its monthly-equivalent price; every day one ended, the
  // opposite. Walking these in date order and accumulating gives the real
  // MRR on any given day — not an estimate, the actual Stripe price history.
  const mrrEvents: { ts: number; delta: number }[] = [];

  await Promise.all(
    (orgs ?? []).map(
      async (org: { id: string; name: string; plan_id: string; stripe_subscription_id: string; promo_code_used: string | null; is_complimentary: boolean }) => {
        let sub: Stripe.Subscription;
        try {
          sub = await stripe.subscriptions.retrieve(org.stripe_subscription_id, { expand: ['items.data.price', 'discounts'] });
        } catch {
          return;
        }
        if (!['active', 'trialing'].includes(sub.status)) return;

        // Free-forever grant: never real revenue, excluded from MRR/ARR
        // (and from every "payant" count elsewhere) — reported separately
        // instead of silently dropped. is_complimentary is the persisted
        // version of this same live check, kept in sync here so every other
        // admin screen agrees with this one without its own Stripe call.
        const freeCoupon = findFreeForeverCoupon(sub);
        if (freeCoupon) {
          complimentaryCount += 1;
          complimentaryAccounts.push({ id: org.id, name: org.name, code: freeCoupon });
          if (!org.promo_code_used) {
            await admin.from('organizations').update({ promo_code_used: freeCoupon }).eq('id', org.id);
          }
          if (!org.is_complimentary) {
            await admin.from('organizations').update({ is_complimentary: true }).eq('id', org.id);
          }
          return;
        }
        if (org.is_complimentary) {
          await admin.from('organizations').update({ is_complimentary: false }).eq('id', org.id);
        }

        const item = sub.items.data[0];
        if (!item?.price) return;
        const price = item.price as Stripe.Price;
        const unitAmount = (price.unit_amount ?? 0) / 100;
        const monthlyEquivalent = price.recurring?.interval === 'year' ? unitAmount / 12 : unitAmount;
        // Basil returns the discounts in sub.discounts (sub.discount is
        // gone), so both are read.
        const discountFactor = remainingShare(sub, unitAmount);
        const realMonthly = monthlyEquivalent * discountFactor;

        const planInfo = priceToPlan.get(price.id) ?? { id: org.plan_id, name: org.plan_id };
        if (!byPlan.has(planInfo.id)) byPlan.set(planInfo.id, { plan_id: planInfo.id, plan_name: planInfo.name, active_count: 0, trialing_count: 0, mrr_chf: 0 });
        const bucket = byPlan.get(planInfo.id)!;

        if (sub.status === 'active') {
          mrrActiveChf += realMonthly;
          activeCount += 1;
          bucket.active_count += 1;
          bucket.mrr_chf += realMonthly;
          if (sub.start_date && sub.start_date >= monthStartTs) newMrrThisMonthChf += realMonthly;
          if (sub.start_date) mrrEvents.push({ ts: sub.start_date, delta: realMonthly });
          // Real Stripe signal, already on the object we just fetched — an
          // active sub Stripe has flagged as cancel_at_period_end won't
          // renew. Early-warning churn, not yet counted as lost.
          if (sub.cancel_at_period_end) activeCancellingCount += 1;
        } else if (sub.cancel_at_period_end) {
          // Trialing, but the customer already clicked cancel before ever
          // converting — Stripe will end this at trial_end with no charge.
          // Counting its price in "MRR en attente (essais)" would project
          // money that's already known not to come; it belongs in
          // scheduled cancellations instead, same as an active sub that
          // won't renew.
          trialingCancellingCount += 1;
        } else {
          mrrTrialingChf += realMonthly;
          trialingCount += 1;
          bucket.trialing_count += 1;
        }
      },
    ),
  );

  // Lifetime + this-month revenue actually collected, from real (non-internal)
  // customers only — cross-referenced against our own org records rather than
  // trusting Stripe's customer list wholesale (which may include stray test
  // customers created before an org row existed, or ones from removed orgs).
  // Also the base list for churn below: cancellation clears
  // stripe_subscription_id (see stripe-webhook customer.subscription.deleted),
  // so a churned org is invisible to the `orgs` query above but still has its
  // stripe_customer_id — that's the only way to find what was lost this month.
  const { data: allRealOrgs } = await admin
    .from('organizations')
    .select('id, name, stripe_customer_id, created_at')
    .eq('is_internal', false)
    .not('stripe_customer_id', 'is', null);
  const knownCustomerIds = new Set((orgs ?? []).map((o: { stripe_customer_id: string | null }) => o.stripe_customer_id).filter(Boolean));
  for (const o of allRealOrgs ?? []) knownCustomerIds.add(o.stripe_customer_id);
  const orgNameByCustomerId = new Map<string, string>();
  for (const o of allRealOrgs ?? []) if (o.stripe_customer_id) orgNameByCustomerId.set(o.stripe_customer_id, o.name);

  let churnedMrrThisMonthChf = 0;
  let churnedCountThisMonth = 0;
  await Promise.all(
    (allRealOrgs ?? []).map(async (o: { stripe_customer_id: string }) => {
      let canceled: Stripe.ApiList<Stripe.Subscription>;
      try {
        // limit 10, not just "this month" — every past cancellation feeds
        // the MRR-history chart below, not only this month's churn number.
        canceled = await stripe.subscriptions.list({ customer: o.stripe_customer_id, status: 'canceled', limit: 10, expand: ['data.items.data.price', 'data.discounts'] });
      } catch {
        return;
      }
      for (const sub of canceled.data) {
        if (findFreeForeverCoupon(sub)) continue; // never contributed real MRR — not a churn loss
        const price = sub.items.data[0]?.price as Stripe.Price | undefined;
        if (!price || !sub.canceled_at) continue;
        const unitAmount = (price.unit_amount ?? 0) / 100;
        const realMonthly = price.recurring?.interval === 'year' ? unitAmount / 12 : unitAmount;
        if (sub.canceled_at >= monthStartTs) {
          churnedMrrThisMonthChf += realMonthly;
          churnedCountThisMonth += 1;
        }
        if (sub.start_date) mrrEvents.push({ ts: sub.start_date, delta: realMonthly });
        mrrEvents.push({ ts: sub.canceled_at, delta: -realMonthly });
      }
    }),
  );
  mrrEvents.sort((a, b) => a.ts - b.ts);

  // Every real (non-internal) org's signup date feeds the growth chart's
  // "inscriptions" series — cheap since there are only ever a few dozen.
  const signupsByDay = new Map<string, number>();
  for (const o of allRealOrgs ?? []) {
    const day = new Date(o.created_at).toISOString().slice(0, 10);
    signupsByDay.set(day, (signupsByDay.get(day) ?? 0) + 1);
  }

  // "Encaissé" means real cash in hand, not the gross invoice amount — Stripe
  // takes its processing fee (card scheme + Stripe's own cut) out of every
  // charge before the remainder ever reaches the bank account. See
  // getInvoiceFeeChf's comment for why this goes through Invoice.payments ->
  // PaymentIntent -> latest_charge rather than the (now-empty) Invoice.charge
  // field. A payment_intent whose fee fails to resolve degrades to fee=0 for
  // that one invoice rather than failing the whole overview — logged so it's
  // visible, never silent.
  let caTotalChf = 0;
  let caThisMonthChf = 0;
  let feesTotalChf = 0;
  let feesThisMonthChf = 0;
  const revenueByDay = new Map<string, number>();
  const firstPaymentByCustomer = new Map<string, number>();
  const transactions: { id: string; customer_name: string; number: string | null; amount_chf: number; fee_chf: number; date: string }[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < 5; page++) {
    const invoices: Stripe.ApiList<Stripe.Invoice> = await stripe.invoices.list({
      status: 'paid',
      limit: 100,
      starting_after: startingAfter,
      expand: ['data.payments.data.payment'],
    });
    for (const inv of invoices.data) {
      const customerId = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
      if (!customerId || !knownCustomerIds.has(customerId)) continue;
      const amount = (inv.amount_paid ?? 0) / 100;
      const paidAtTs = inv.status_transitions?.paid_at ?? inv.created;

      const feeChf = amount > 0 ? await getInvoiceFeeChf(stripe, inv) : 0;
      const netAmount = amount - feeChf;

      caTotalChf += netAmount;
      feesTotalChf += feeChf;
      if (paidAtTs >= monthStartTs) {
        caThisMonthChf += netAmount;
        feesThisMonthChf += feeChf;
      }
      if (amount > 0) {
        const day = dayKey(paidAtTs);
        revenueByDay.set(day, (revenueByDay.get(day) ?? 0) + netAmount);
        const existing = firstPaymentByCustomer.get(customerId);
        if (!existing || paidAtTs < existing) firstPaymentByCustomer.set(customerId, paidAtTs);
        transactions.push({
          id: inv.id,
          customer_name: orgNameByCustomerId.get(customerId) ?? inv.customer_name ?? 'Client',
          number: inv.number ?? null,
          amount_chf: round2(netAmount),
          fee_chf: round2(feeChf),
          date: new Date(paidAtTs * 1000).toISOString(),
        });
      }
    }
    if (!invoices.has_more) break;
    startingAfter = invoices.data[invoices.data.length - 1]?.id;
  }
  transactions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  // Refunds: money given back to a customer leaves the Stripe balance too,
  // so "encaissé" drops by the refunded amount on the day of the refund
  // (Stripe keeps its original processing fee). Listed separately for the
  // admin ledger, which records each refund as its own expense.
  const invoiceNumberById = new Map(transactions.map((t) => [t.id, t.number]));
  const refunds: { id: string; customer_name: string; number: string | null; amount_chf: number; date: string; reason: string | null }[] = [];
  let refundsTotalChf = 0;
  let refundsThisMonthChf = 0;
  let refundAfter: string | undefined;
  for (let page = 0; page < 3; page++) {
    let list: Stripe.ApiList<Stripe.Refund>;
    try {
      list = await stripe.refunds.list({ limit: 100, starting_after: refundAfter, expand: ['data.charge'] });
    } catch (err) {
      console.error('refunds.list failed', err);
      break;
    }
    for (const r of list.data) {
      if (r.status !== 'succeeded' && r.status !== 'pending') continue;
      const charge = r.charge && typeof r.charge === 'object' ? (r.charge as Stripe.Charge) : null;
      const customerId = charge ? (typeof charge.customer === 'string' ? charge.customer : charge.customer?.id) : null;
      if (!customerId || !knownCustomerIds.has(customerId)) continue;
      const amount = (r.amount ?? 0) / 100;
      if (amount <= 0) continue;
      const invoiceId = (charge as unknown as { invoice?: string | { id: string } | null })?.invoice;
      const invId = typeof invoiceId === 'string' ? invoiceId : invoiceId?.id ?? null;
      refundsTotalChf += amount;
      if (r.created >= monthStartTs) refundsThisMonthChf += amount;
      const day = dayKey(r.created);
      revenueByDay.set(day, (revenueByDay.get(day) ?? 0) - amount);
      refunds.push({
        id: r.id,
        customer_name: orgNameByCustomerId.get(customerId) ?? charge?.billing_details?.name ?? 'Client',
        number: (invId && invoiceNumberById.get(invId)) ?? null,
        amount_chf: round2(amount),
        date: new Date(r.created * 1000).toISOString(),
        reason: r.reason ?? null,
      });
    }
    if (!list.has_more) break;
    refundAfter = list.data[list.data.length - 1]?.id;
  }
  caTotalChf -= refundsTotalChf;
  caThisMonthChf -= refundsThisMonthChf;

  // Daily growth series for the last 90 days — the client filters this down
  // to "aujourd'hui" / "7 jours" / "ce mois" / "depuis toujours" itself,
  // one fetch covers every period switch without re-querying Stripe.
  const firstPaymentDays = Array.from(firstPaymentByCustomer.values())
    .map((ts) => dayKey(ts))
    .sort();
  const earliestSignup = (allRealOrgs ?? []).reduce((min: string | null, o: { created_at: string }) => {
    const day = new Date(o.created_at).toISOString().slice(0, 10);
    return !min || day < min ? day : min;
  }, null as string | null);
  const rangeStart = earliestSignup ?? new Date().toISOString().slice(0, 10);
  const points: { date: string; signups: number; revenue_chf: number; paying_cumulative: number; mrr_chf: number }[] = [];
  let cursor = new Date(`${rangeStart}T00:00:00Z`);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  let payingIdx = 0;
  let mrrIdx = 0;
  let runningMrr = 0;
  while (cursor <= today) {
    const day = cursor.toISOString().slice(0, 10);
    while (payingIdx < firstPaymentDays.length && firstPaymentDays[payingIdx] <= day) payingIdx += 1;
    while (mrrIdx < mrrEvents.length && dayKey(mrrEvents[mrrIdx].ts) <= day) {
      runningMrr += mrrEvents[mrrIdx].delta;
      mrrIdx += 1;
    }
    points.push({
      date: day,
      signups: signupsByDay.get(day) ?? 0,
      revenue_chf: round2(revenueByDay.get(day) ?? 0),
      paying_cumulative: payingIdx,
      mrr_chf: round2(Math.max(0, runningMrr)),
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const promoCounts = new Map<string, { code: string; org_count: number; active_count: number; trialing_count: number }>();
  for (const org of orgs ?? []) {
    if (!org.promo_code_used) continue;
    if (!promoCounts.has(org.promo_code_used)) {
      promoCounts.set(org.promo_code_used, { code: org.promo_code_used, org_count: 0, active_count: 0, trialing_count: 0 });
    }
    const bucket = promoCounts.get(org.promo_code_used)!;
    bucket.org_count += 1;
    if (org.subscription_status === 'active') bucket.active_count += 1;
    else if (org.subscription_status === 'trialing') bucket.trialing_count += 1;
  }

  return {
    mrr_active_chf: round2(mrrActiveChf),
    mrr_trialing_chf: round2(mrrTrialingChf),
    arr_chf: round2(mrrActiveChf * 12),
    new_mrr_this_month_chf: round2(newMrrThisMonthChf),
    churned_mrr_this_month_chf: round2(churnedMrrThisMonthChf),
    churned_count_this_month: churnedCountThisMonth,
    net_mrr_this_month_chf: round2(newMrrThisMonthChf - churnedMrrThisMonthChf),
    ca_total_chf: round2(caTotalChf),
    ca_this_month_chf: round2(caThisMonthChf),
    stripe_fees_total_chf: round2(feesTotalChf),
    stripe_fees_this_month_chf: round2(feesThisMonthChf),
    active_count: activeCount,
    trialing_count: trialingCount,
    scheduled_cancellations_count: activeCancellingCount + trialingCancellingCount,
    // The half of scheduled_cancellations_count NOT already inside
    // active_count — the denominator for an honest "% of everything still
    // alive that's already leaving" is active_count + trialing_count +
    // trialing_cancelling_count (adding activeCancellingCount again would
    // double-count subs already inside active_count).
    trialing_cancelling_count: trialingCancellingCount,
    complimentary_count: complimentaryCount,
    complimentary_accounts: complimentaryAccounts,
    by_plan: Array.from(byPlan.values())
      .map((b) => ({ ...b, mrr_chf: round2(b.mrr_chf) }))
      .sort((a, b) => b.mrr_chf - a.mrr_chf),
    promo_codes: Array.from(promoCounts.values()).sort((a, b) => b.org_count - a.org_count),
    timeseries: points,
    recent_transactions: transactions.slice(0, 100),
    refunds_total_chf: round2(refundsTotalChf),
    refunds_this_month_chf: round2(refundsThisMonthChf),
    recent_refunds: refunds.slice(0, 100),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
