import { documentsFrom } from '../_shared/senders.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { applyEmailVariables, base64FromBytes, buildDocumentEmailHtml, sendResendEmail } from '../_shared/resend.ts';
import { fetchStorageBytes } from '../_shared/pdf-helpers.ts';
import { pdfT, resolveDocLocale } from '../_shared/pdf-i18n.ts';
import { salesInboxReplyTo } from '../_shared/sales-inbox.ts';

const BUCKET = 'opus-storage';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { devis_id, custom_message, include_link } = await req.json();
    // « Inclure le lien de consultation en ligne » (the send window). Absent
    // (older app versions, re-sends from the e-mail list): the link stays,
    // as before.
    const includeLink = include_link !== false;
    if (!devis_id) return json({ error: 'devis_id requis' }, 400);

    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) {
      return json({ error: "L'envoi d'e-mail n'est pas encore configuré côté serveur." }, 500);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    // Bound to the caller's JWT: RLS enforces the caller belongs to the org
    // that owns this devis before anything else here runs.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: devis, error: devisError } = await userClient.from('devis').select('*').eq('id', devis_id).single();
    if (devisError || !devis) return json({ error: 'Devis introuvable ou accès refusé' }, 404);
    if (!devis.client_email) return json({ error: "Ce devis n'a pas d'adresse e-mail client." }, 400);
    if (devis.status === 'draft') return json({ error: "Finalisez d'abord le devis (passez-le à \"Prêt à l'envoi\") avant de l'envoyer." }, 400);

    const { data: org } = await admin
      .from('organizations')
      .select('name, email, plan_id, devis_email_message, email_signature, locale')
      .eq('id', devis.organization_id)
      .single();
    const locale = resolveDocLocale(devis, org);

    const { data: plan } = await admin.from('plans').select('has_email_sending').eq('id', org?.plan_id).single();
    if (plan && plan.has_email_sending === false) {
      return json({ error: "L'envoi de devis par e-mail n'est pas disponible sur votre plan. Passez à un plan supérieur pour l'activer." }, 403);
    }

    // Always regenerate right before sending — a resent devis must reflect
    // any edits made since the last generation, not a stale PDF.
    const genRes = await fetch(`${supabaseUrl}/functions/v1/generate-devis-pdf`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ devis_id }),
    });
    const genData = await genRes.json().catch(() => null);
    if (!genRes.ok || !genData?.path) {
      return json({ error: genData?.error ?? 'Échec de la génération du PDF du devis.' }, 500);
    }

    const pdfFile = await fetchStorageBytes(admin, BUCKET, genData.path);
    if (!pdfFile) return json({ error: 'Le PDF du devis est introuvable dans le stockage.' }, 500);

    const orgName = org?.name ?? 'Notre entreprise';
    const publicUrl = `https://cantia.ch/devis-client/${devis.public_token}`;

    let projectName: string | null = null;
    if (devis.project_id) {
      const { data: project } = await admin.from('projects').select('name').eq('id', devis.project_id).single();
      projectName = project?.name ?? null;
    }
    const vars = { client: devis.client_name ?? '', entreprise: orgName, numero: devis.number ?? '', chantier: projectName ?? '' };

    const rawMessage =
      String(custom_message ?? org?.devis_email_message ?? '').trim() ||
      pdfT(locale, 'devisDefaultMessage');
    const rawSignature = String(org?.email_signature ?? '').trim() || `${pdfT(locale, 'emailSignatureFallback')}\n${orgName}`;
    const bodyMessage = applyEmailVariables(rawMessage, vars);
    const signature = applyEmailVariables(rawSignature, vars);

    const subject = `${pdfT(locale, 'devisLabel')} ${devis.number ?? ''} — ${orgName}`;
    const html = buildDocumentEmailHtml({
      clientName: devis.client_name,
      bodyMessage,
      includeGreeting: false,
      linkUrl: includeLink ? publicUrl : null,
      linkLabel: pdfT(locale, 'viewAndSignDevis'),
      linkHint: pdfT(locale, 'withoutAccount'),
      signature,
      locale,
    });

    const { ok, error, id: emailId } = await sendResendEmail({
      apiKey,
      from: documentsFrom(orgName),
      to: [devis.client_email],
      replyTo: await salesInboxReplyTo(admin, devis.organization_id, org?.email),
      subject,
      html,
      attachments: [{ filename: `Devis-${devis.number ?? devis_id}.pdf`, content: base64FromBytes(pdfFile.bytes) }],
      tags: [{ name: 'devis_id', value: devis_id }],
    });
    if (!ok) return json({ error }, 502);

    // Starting point of the sales tracking timeline and of the follow-up
    // schedule (see devis_events).
    await admin.from('devis_events').insert({
      organization_id: devis.organization_id,
      devis_id,
      kind: 'sent',
      resend_email_id: emailId ?? null,
      meta: { to: devis.client_email },
    });

    if (devis.status === 'ready') {
      await admin.from('devis').update({ status: 'sent' }).eq('id', devis_id);
    }

    return json({ sent: true });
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
