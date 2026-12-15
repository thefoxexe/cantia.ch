import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@17.5.0';

// Same shared secret as dispatch-notification/bexio-cron-sync — see
// 20260828140000_dispatch_secret_vault.sql. Calls the sibling edge function
// directly rather than duplicating its email logic here.
async function notifyTrialEnded(organizationId: string): Promise<void> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const dispatchSecret = Deno.env.get('DISPATCH_SECRET') ?? '';
  await fetch(`${supabaseUrl}/functions/v1/send-trial-ended-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Dispatch-Secret': dispatchSecret },
    body: JSON.stringify({ organization_id: organizationId }),
  });
}

async function notifyPaymentFailed(organizationId: string): Promise<void> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const dispatchSecret = Deno.env.get('DISPATCH_SECRET') ?? '';
  await fetch(`${supabaseUrl}/functions/v1/send-payment-failed-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Dispatch-Secret': dispatchSecret },
    body: JSON.stringify({ organization_id: organizationId }),
  });
}

// Welcome, cancellation, plan change: send-billing-email (deduplicated
// there). Best-effort: never fails the webhook.
async function notifyBilling(payload: Record<string, unknown>): Promise<void> {
  try {
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-billing-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Dispatch-Secret': Deno.env.get('DISPATCH_SECRET') ?? '' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) console.error('send-billing-email', payload.kind, res.status, await res.text());
  } catch (err) {
    console.error('notifyBilling failed', payload.kind, err);
  }
}

// End of access when a cancellation is scheduled: an explicit cancel_at,
// or the end of the current period when cancel_at_period_end is set (the
// period end lives on the items since API 2025-03-31.basil). Null otherwise.
function scheduledCancelAt(subscription: Stripe.Subscription): string | null {
  if (subscription.status === 'canceled') return null;
  if (subscription.cancel_at) return new Date(subscription.cancel_at * 1000).toISOString();
  if (!subscription.cancel_at_period_end) return null;
  const end = subscription.items?.data?.[0]?.current_period_end;
  return end ? new Date(end * 1000).toISOString() : null;
}

// Stripe's own cancellation reason (feedback + comment), asked by the
// customer portal when it is set to collect it. Stored once per cancellation
// in subscription_cancellation_reasons, next to the reason picked in the app.
// Best-effort: never fails the webhook (the table may not exist yet).
async function saveStripeCancellationReason(admin: ReturnType<typeof createClient>, organizationId: string, subscription: Stripe.Subscription): Promise<void> {
  const details = subscription.cancellation_details;
  const feedback = details?.feedback ?? null;
  const comment = details?.comment?.trim() ? details.comment.trim().slice(0, 2000) : null;
  if (!feedback && !comment) return;
  try {
    const since = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString();
    const { data: existing } = await admin
      .from('subscription_cancellation_reasons')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('source', 'stripe')
      .gte('created_at', since)
      .limit(1);
    if (existing && existing.length) return;
    await admin.from('subscription_cancellation_reasons').insert({ organization_id: organizationId, source: 'stripe', reason: feedback, comment });
  } catch (err) {
    console.error('saveStripeCancellationReason failed', err);
  }
}

// Powers the "log per organization" timeline on the admin org detail
// screen — best-effort: a logging failure must never fail the webhook
// itself (Stripe already got its confirmation via the row update above).
async function logOrgEvent(
  admin: ReturnType<typeof createClient>,
  organizationId: string,
  eventType: 'activated' | 'trial_started' | 'plan_changed' | 'canceled',
  detail: Record<string, unknown> = {},
): Promise<void> {
  try {
    await admin.from('organization_subscription_events').insert({ organization_id: organizationId, event_type: eventType, detail });
  } catch (err) {
    console.error('logOrgEvent failed', eventType, err);
  }
}

// ---------------------------------------------------------------------------
// Cantia Partners commissions (see 20260929150000_partners_commissions.sql).
// All the rules (attribution, 12-month window, 25%, 30 days) live in the
// database functions; this only extracts the Stripe facts. Best-effort: a
// failure is logged and never fails the billing webhook itself.

const STRIPE_API_VERSION = '2025-03-31.basil';

// deno-lint-ignore no-explicit-any
async function findOrganizationForInvoice(admin: ReturnType<typeof createClient>, invoice: any): Promise<string | null> {
  const customer = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
  if (customer) {
    const { data } = await admin.from('organizations').select('id').eq('stripe_customer_id', customer).limit(1).maybeSingle();
    if (data?.id) return data.id;
  }
  const subscription =
    (typeof invoice.subscription === 'string' ? invoice.subscription : null) ??
    invoice.parent?.subscription_details?.subscription ??
    null;
  if (subscription) {
    const { data } = await admin.from('organizations').select('id').eq('stripe_subscription_id', subscription).limit(1).maybeSingle();
    if (data?.id) return data.id;
  }
  return invoice.parent?.subscription_details?.metadata?.organization_id ?? invoice.subscription_details?.metadata?.organization_id ?? null;
}

// Basil invoices no longer carry payment_intent: it comes from the
// invoice's payments (needed to match a later refund or dispute).
// deno-lint-ignore no-explicit-any
async function paymentIntentForInvoice(stripeKey: string, invoice: any): Promise<string | null> {
  if (typeof invoice.payment_intent === 'string') return invoice.payment_intent;
  try {
    const res = await fetch(`https://api.stripe.com/v1/invoice_payments?invoice=${encodeURIComponent(invoice.id)}&limit=3`, {
      headers: { Authorization: `Bearer ${stripeKey}`, 'Stripe-Version': STRIPE_API_VERSION },
    });
    if (!res.ok) return null;
    const body = await res.json();
    // deno-lint-ignore no-explicit-any
    const paid = (body.data ?? []).find((p: any) => p.status === 'paid') ?? body.data?.[0];
    const pi = paid?.payment?.payment_intent;
    return typeof pi === 'string' ? pi : pi?.id ?? null;
  } catch {
    return null;
  }
}

// deno-lint-ignore no-explicit-any
async function recordPartnerCommission(admin: ReturnType<typeof createClient>, stripeKey: string, invoice: any): Promise<void> {
  try {
    const paidCents = Number(invoice.amount_paid ?? 0);
    if (paidCents <= 0) return;
    const organizationId = await findOrganizationForInvoice(admin, invoice);
    if (!organizationId) return;
    // Quick exit for the (large) majority of organizations nobody referred.
    const { data: attribution } = await admin.from('referral_attributions').select('organization_id').eq('organization_id', organizationId).maybeSingle();
    if (!attribution) return;

    // deno-lint-ignore no-explicit-any
    const taxCents = Array.isArray(invoice.total_taxes) ? invoice.total_taxes.reduce((sum: number, t: any) => sum + Number(t.amount ?? 0), 0) : Number(invoice.tax ?? 0);
    const netChf = Math.max(0, paidCents - taxCents) / 100;
    const line = invoice.lines?.data?.[0];
    const periodDays = line?.period ? (Number(line.period.end) - Number(line.period.start)) / 86400 : 0;
    const billing = periodDays > 40 ? 'yearly' : 'monthly';
    const paidAtSeconds = invoice.status_transitions?.paid_at ?? invoice.created;
    const paymentIntent = await paymentIntentForInvoice(stripeKey, invoice);

    const { data, error } = await admin.rpc('partners_record_payment', {
      p_organization_id: organizationId,
      p_invoice_id: invoice.id,
      p_payment_intent: paymentIntent,
      p_net_amount_chf: netChf,
      p_paid_at: new Date(Number(paidAtSeconds) * 1000).toISOString(),
      p_billing: billing,
    });
    if (error) console.error('partners_record_payment failed', error);
    else console.log('partners commission', invoice.id, data);
  } catch (err) {
    console.error('recordPartnerCommission failed', err);
  }
}

async function recordPartnerRefund(
  admin: ReturnType<typeof createClient>,
  paymentIntent: string | null,
  eventId: string,
  share: number,
  reason: string,
  reinstate = false,
): Promise<void> {
  if (!paymentIntent) return;
  try {
    const { error } = await admin.rpc('partners_record_refund', {
      p_payment_intent: paymentIntent,
      p_event_id: eventId,
      p_share: share,
      p_reason: reason,
      p_reinstate: reinstate,
    });
    if (error) console.error('partners_record_refund failed', error);
  } catch (err) {
    console.error('recordPartnerRefund failed', err);
  }
}

Deno.serve(async (req: Request) => {
  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!stripeKey || !webhookSecret) {
    console.error('Stripe secrets not configured');
    return new Response('Stripe not configured', { status: 500 });
  }
  const stripe = new Stripe(stripeKey, { apiVersion: '2025-03-31.basil', httpClient: Stripe.createFetchHttpClient() });

  const signature = req.headers.get('stripe-signature');
  const body = await req.text();
  if (!signature) return new Response('Missing signature', { status: 400 });

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
  } catch (err) {
    console.error('Signature verification failed', err);
    return new Response('Invalid signature', { status: 400 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(supabaseUrl, serviceKey);

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        // Mise en route (setup-order): a one-time payment, no subscription.
        // Marked paid once (the status guard makes a replayed event a no-op),
        // then setup-order sends the e-mails.
        if (session.metadata?.kind === 'setup_order') {
          // no_payment_required: a 100 % promotion code (developer access).
          if ((session.payment_status === 'paid' || session.payment_status === 'no_payment_required') && session.metadata.order_id) {
            const { data: marked } = await admin
              .from('setup_orders')
              .update({
                status: 'paid',
                paid_at: new Date().toISOString(),
                ...(session.amount_total != null ? { amount_chf: session.amount_total / 100 } : {}),
                stripe_payment_intent: session.payment_intent ? String(session.payment_intent) : null,
              })
              .eq('id', session.metadata.order_id)
              .eq('status', 'pending_payment')
              .select('id');
            if (marked && marked.length) {
              await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/setup-order`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Dispatch-Secret': Deno.env.get('DISPATCH_SECRET') ?? '' },
                body: JSON.stringify({ action: 'paid', order_id: session.metadata.order_id }),
              }).catch((err) => console.error('setup-order paid e-mails failed', err));
            }
          }
          break;
        }
        const organizationId = session.metadata?.organization_id ?? session.client_reference_id;
        const planId = session.metadata?.plan_id;
        if (organizationId && session.subscription) {
          // This is the only place plan_id/plan_selected get set for a new
          // organization — both are service-role-only (see the 20260902070000
          // migration) precisely so a client can't grant itself access before
          // Stripe actually confirms the checkout.
          await admin
            .from('organizations')
            .update({
              stripe_subscription_id: String(session.subscription),
              stripe_customer_id: String(session.customer),
              plan_id: planId ?? undefined,
              subscription_status: 'active',
              plan_selected: true,
            })
            .eq('id', organizationId);
          await logOrgEvent(admin, organizationId, 'activated', { plan_id: planId ?? null });
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.created': {
        const subscription = event.data.object as Stripe.Subscription;
        const organizationId = subscription.metadata?.organization_id;
        if (organizationId) {
          const priceId = subscription.items.data[0]?.price?.id;
          let planId = subscription.metadata?.plan_id;
          if (priceId) {
            const { data: plan } = await admin
              .from('plans')
              .select('id')
              .or(`stripe_price_id.eq.${priceId},stripe_price_id_yearly.eq.${priceId}`)
              .maybeSingle();
            if (plan) planId = plan.id;
            else {
              // An offer price (Black Friday…, price_offers) is the same
              // plan at another price.
              const { data: offerPlan } = await admin
                .from('price_offers')
                .select('plan_id')
                .or(`stripe_price_id.eq.${priceId},stripe_price_id_yearly.eq.${priceId}`)
                .limit(1)
                .maybeSingle();
              if (offerPlan) planId = offerPlan.plan_id;
            }
          }
          // Read before overwriting — needed to tell a genuinely new trial
          // (created, currently trialing) from a routine update, and to
          // notice a plan change, for the org's event timeline below.
          const { data: orgBefore } = await admin
            .from('organizations')
            .select('plan_id, stripe_subscription_id, subscription_cancel_at')
            .eq('id', organizationId)
            .maybeSingle();

          // The real trial end, straight from Stripe, replaces the old
          // naive "+14 days from org creation" default — reflects any
          // Stripe-side adjustment and stays null once the trial's over.
          const trialEndsAt = subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null;

          // A subscription only means "this org is actually paying/on a
          // valid trial" while it's 'trialing' or 'active' — everything
          // else (past_due, unpaid, incomplete, incomplete_expired, paused)
          // means the post-trial (or renewal) charge failed. Previously
          // only an outright customer.subscription.deleted event revoked
          // access; a failed charge could leave a subscription sitting in
          // past_due for Stripe's whole Smart Retry window (days to weeks)
          // while the org kept full access. Clearing plan_id here — same
          // mechanism customer.subscription.deleted below already uses —
          // sends every member of the org (not just the owner: they all
          // read this same organizations row through their own session,
          // see app/_layout.tsx's redirect gate) straight back to
          // choose-plan the moment a charge fails, and self-heals: if a
          // later retry succeeds, the next update webhook reports 'active'
          // and restores plan_id normally.
          const hasAccess = subscription.status === 'trialing' || subscription.status === 'active';
          // An older subscription of this organization (e.g. a past_due one
          // left behind when the customer paid through a new Checkout) must
          // not cut the access the new one gives.
          if (!hasAccess && orgBefore?.stripe_subscription_id && orgBefore.stripe_subscription_id !== subscription.id) {
            console.log('ignored stale subscription', subscription.id, subscription.status);
            break;
          }
          // The org's one free trial is spent here — the moment Stripe
          // actually creates a subscription that's trialing — not back in
          // stripe-checkout when the Checkout Session was merely created.
          // A session someone abandons before entering payment details
          // never reaches this event at all, so it no longer burns their
          // trial; see the note in stripe-checkout for the bug this fixes.
          const grantsTrial = event.type === 'customer.subscription.created' && subscription.status === 'trialing';
          await admin
            .from('organizations')
            .update({
              stripe_subscription_id: subscription.id,
              plan_id: hasAccess ? planId ?? undefined : null,
              plan_selected: hasAccess ? undefined : false,
              subscription_status: subscription.status,
              subscription_cancel_at: scheduledCancelAt(subscription),
              trial_ends_at: trialEndsAt,
              // Cleared the moment access comes back (a successful retry,
              // or a manual fix) so a later, genuinely new payment failure
              // on this same organization is free to send the e-mail
              // again — see send-payment-failed-email's idempotency claim.
              payment_failed_email_sent_at: hasAccess ? null : undefined,
              ...(grantsTrial ? { trial_used: true } : {}),
            })
            .eq('id', organizationId);

          // A welcome code (trial_offer_codes) is spent once its trial exists.
          const offerCode = subscription.metadata?.offer_code;
          if (grantsTrial && offerCode) {
            await admin
              .from('trial_offer_codes')
              .update({ redeemed_at: new Date().toISOString() })
              .eq('code', offerCode)
              .eq('organization_id', organizationId)
              .is('redeemed_at', null);
          }

          // The customer asked to cancel at the end of the period (Stripe
          // portal): keep the reason they gave, if any.
          const previous = (event.data as { previous_attributes?: Partial<Stripe.Subscription> }).previous_attributes;
          if (subscription.cancel_at_period_end && previous?.cancel_at_period_end === false) {
            await saveStripeCancellationReason(admin, organizationId, subscription);
          }

          // Welcome e-mail as soon as a subscription starts, trial included.
          // Sent once per organization (send-billing-email keeps the log).
          if (event.type === 'customer.subscription.created' && hasAccess) {
            await notifyBilling({ kind: 'welcome', organization_id: organizationId, plan_id: planId ?? null, trial_end: subscription.status === 'trialing' ? trialEndsAt : null });
          }

          // A cancellation was just scheduled (none before): confirm it with
          // the end date. Once per end date.
          const cancelAt = scheduledCancelAt(subscription);
          if (cancelAt && hasAccess && !orgBefore?.subscription_cancel_at) {
            await notifyBilling({ kind: 'cancel_scheduled', organization_id: organizationId, cancel_at: cancelAt });
          }

          if (grantsTrial) {
            await logOrgEvent(admin, organizationId, 'trial_started', { plan_id: planId ?? null, trial_end: trialEndsAt });
          } else if (!hasAccess && orgBefore?.plan_id) {
            await logOrgEvent(admin, organizationId, 'canceled', { was_trialing: false, reason: 'payment_failed', status: subscription.status });
            // Same fire-and-log pattern as notifyTrialEnded below: never let
            // an e-mail failure fail the webhook itself.
            try {
              await notifyPaymentFailed(organizationId);
            } catch (err) {
              console.error('notifyPaymentFailed failed', err);
            }
          } else if (planId && orgBefore?.plan_id && orgBefore.plan_id !== planId) {
            await logOrgEvent(admin, organizationId, 'plan_changed', { from: orgBefore.plan_id, to: planId });
            const price = subscription.items.data[0]?.price;
            await notifyBilling({
              kind: 'plan_changed',
              organization_id: organizationId,
              event_id: event.id,
              from: orgBefore.plan_id,
              to: planId,
              amount_chf: price?.unit_amount != null ? price.unit_amount / 100 : null,
              interval: price?.recurring?.interval ?? 'month',
            });
          }
        }
        break;
      }
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const organizationId = subscription.metadata?.organization_id;
        if (organizationId) {
          // Was it a trial that never converted, or a real paying customer
          // who churned? Only the former gets the trial-ended e-mail — read
          // the status BEFORE overwriting it below.
          const { data: orgBefore } = await admin
            .from('organizations')
            .select('subscription_status, stripe_subscription_id')
            .eq('id', organizationId)
            .maybeSingle();
          // An older subscription ending (replaced by a newer one) does not
          // touch the organization.
          if (orgBefore?.stripe_subscription_id && orgBefore.stripe_subscription_id !== subscription.id) {
            console.log('ignored stale subscription deletion', subscription.id);
            break;
          }
          const wasTrialing = orgBefore?.subscription_status === 'trialing';

          await logOrgEvent(admin, organizationId, 'canceled', {
            was_trialing: wasTrialing,
            feedback: subscription.cancellation_details?.feedback ?? null,
            reason: subscription.cancellation_details?.reason ?? null,
          });
          await saveStripeCancellationReason(admin, organizationId, subscription);

          // No free plan to fall back to — cancelling locks the org out.
          // plan_id is cleared (not just plan_selected) so app/_layout.tsx's
          // gate, which now checks plan_id directly, sends them straight
          // back to choose-plan instead of leaving a stale plan_id that
          // reads as "on a real plan" anywhere that inspects it directly.
          await admin
            .from('organizations')
            .update({
              plan_id: null,
              plan_selected: false,
              stripe_subscription_id: null,
              subscription_status: 'canceled',
              subscription_cancel_at: null,
            })
            .eq('id', organizationId);

          if (wasTrialing) {
            // Awaited (the edge runtime can cut off unawaited work once the
            // response is sent) but caught locally: a failure here must
            // never make Stripe retry the whole webhook, which already
            // succeeded.
            try {
              await notifyTrialEnded(organizationId);
            } catch (err) {
              console.error('notifyTrialEnded failed', err);
            }
          }
        }
        break;
      }
      case 'invoice.paid': {
        // Partners earn on subscriptions only, not on a Mise en route.
        // deno-lint-ignore no-explicit-any
        if ((event.data.object as any).metadata?.kind === 'setup_order') break;
        await recordPartnerCommission(admin, stripeKey, event.data.object);
        break;
      }
      case 'charge.refunded': {
        // deno-lint-ignore no-explicit-any
        const charge = event.data.object as any;
        const pi = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id ?? null;
        // The refund this event is about (the newest), not the cumulative
        // total, so a second partial refund doesn't cut twice.
        const latest = charge.refunds?.data?.[0];
        const refunded = latest?.amount != null ? Number(latest.amount) : Number(charge.amount_refunded);
        const share = charge.amount ? refunded / Number(charge.amount) : 1;
        await recordPartnerRefund(admin, pi, event.id, share, 'refund');
        // A fully refunded Mise en route frees its place.
        if (pi && charge.refunded === true) {
          await admin.from('setup_orders').update({ status: 'refunded' }).eq('stripe_payment_intent', pi).neq('status', 'refunded');
        }
        break;
      }
      case 'charge.dispute.created':
      case 'charge.dispute.closed': {
        // deno-lint-ignore no-explicit-any
        const dispute = event.data.object as any;
        const pi = typeof dispute.payment_intent === 'string' ? dispute.payment_intent : dispute.payment_intent?.id ?? null;
        if (event.type === 'charge.dispute.created') await recordPartnerRefund(admin, pi, event.id, 1, 'dispute');
        else if (dispute.status === 'won') await recordPartnerRefund(admin, pi, event.id, 0, 'dispute won', true);
        break;
      }
      default:
        break;
    }
  } catch (err) {
    console.error('Webhook handling error', err);
    return new Response('Webhook handler error', { status: 500 });
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
