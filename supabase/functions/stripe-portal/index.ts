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

    const { return_url, flow } = await req.json();
    if (!return_url && flow !== 'resume') return json({ error: 'return_url requis' }, 400);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Non authentifié' }, 401);

    const { data: membership } = await userClient
      .from('organization_members')
      .select('role, locale, organizations(id, name, email, stripe_customer_id, stripe_subscription_id, trial_used)')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();

    if (!membership || !['owner', 'admin'].includes(membership.role)) {
      return json({ error: "Seul un propriétaire ou administrateur peut gérer l'abonnement." }, 403);
    }
    const org = membership.organizations as any;

    if (!org.stripe_customer_id) {
      return json({ error: 'Aucun abonnement Stripe actif pour cette entreprise.' }, 400);
    }

    // "Annuler la résiliation": a cancellation scheduled for the end of the
    // period is undone directly, without going through Stripe's portal.
    if (flow === 'resume') {
      if (!org.stripe_subscription_id) return json({ error: 'Aucun abonnement Stripe actif pour cette entreprise.' }, 400);
      const current = await stripe.subscriptions.retrieve(org.stripe_subscription_id);
      if (current.status === 'canceled') return json({ error: "L'abonnement est déjà terminé. Choisissez une formule pour le réactiver." }, 409);
      const updated = await stripe.subscriptions.update(org.stripe_subscription_id, {
        cancel_at_period_end: false,
        ...(current.cancel_at && !current.cancel_at_period_end ? { cancel_at: '' as unknown as number } : {}),
      });
      const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      await admin
        .from('organizations')
        .update({ subscription_cancel_at: updated.cancel_at ? new Date(updated.cancel_at * 1000).toISOString() : null })
        .eq('id', org.id);
      return json({ resumed: true });
    }

    const params: Stripe.BillingPortal.SessionCreateParams = {
      customer: org.stripe_customer_id,
      return_url,
      // Same member-locale reasoning as stripe-checkout: this is whoever is
      // currently looking at Stripe's hosted page, not the org's document
      // language.
      locale: membership.locale === 'de' ? 'de' : membership.locale === 'it' ? 'it' : 'fr',
    };
    // "Résilier mon abonnement" skips the portal's own menu and drops the
    // user straight into Stripe's cancellation flow for their subscription.
    if (flow === 'cancel' && org.stripe_subscription_id) {
      params.flow_data = {
        type: 'subscription_cancel',
        subscription_cancel: { subscription: org.stripe_subscription_id },
      };
    }

    const session = await stripe.billingPortal.sessions.create(params);

    return json({ url: session.url });
  } catch (err) {
    console.error(err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
