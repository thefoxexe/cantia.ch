import { documentsFrom } from '../_shared/senders.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { applyEmailVariables, buildDocumentEmailHtml, sendResendEmail } from '../_shared/resend.ts';
import { pdfT, resolveDocLocale } from '../_shared/pdf-i18n.ts';
import { callerId, logEmailMessage } from '../_shared/email-log.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// No PDF attachment in v1 — travaux supplémentaires are meant to be
// captured and validated fast from the field; the client's only action is
// the portal link (view, sign, done). Mirrors send-devis-email's shape
// otherwise.
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { extra_work_id, custom_message } = await req.json();
    if (!extra_work_id) return json({ error: 'extra_work_id requis' }, 400);

    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) {
      return json({ error: "L'envoi d'e-mail n'est pas encore configuré côté serveur." }, 500);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: work, error: workError } = await userClient.from('extra_works').select('*').eq('id', extra_work_id).single();
    if (workError || !work) return json({ error: 'Travaux supplémentaires introuvables ou accès refusé' }, 404);
    if (!work.client_email) return json({ error: "Ces travaux supplémentaires n'ont pas d'adresse e-mail client." }, 400);

    const { data: org } = await admin
      .from('organizations')
      .select('name, email, plan_id, extra_work_email_message, email_signature, locale')
      .eq('id', work.organization_id)
      .single();
    const locale = resolveDocLocale(work, org);

    const { data: plan } = await admin.from('plans').select('has_email_sending').eq('id', org?.plan_id).single();
    if (plan && plan.has_email_sending === false) {
      return json({ error: "L'envoi par e-mail n'est pas disponible sur votre plan. Passez à un plan supérieur pour l'activer." }, 403);
    }

    const orgName = org?.name ?? 'Notre entreprise';
    const publicUrl = `https://cantia.ch/travaux-supplementaires-client/${work.public_token}`;

    let projectName: string | null = null;
    if (work.project_id) {
      const { data: project } = await admin.from('projects').select('name').eq('id', work.project_id).single();
      projectName = project?.name ?? null;
    }
    const vars = { client: work.client_name ?? '', entreprise: orgName, numero: work.number ?? '', chantier: projectName ?? '' };

    const rawMessage =
      String(custom_message ?? org?.extra_work_email_message ?? '').trim() ||
      pdfT(locale, 'extraWorkDefaultMessage');
    const rawSignature = String(org?.email_signature ?? '').trim() || `${pdfT(locale, 'emailSignatureFallback')}\n${orgName}`;
    const bodyMessage = applyEmailVariables(rawMessage, vars);
    const signature = applyEmailVariables(rawSignature, vars);

    const subject = `${pdfT(locale, 'extraWorkLabel')} ${work.number ?? ''} — ${orgName}`;
    const html = buildDocumentEmailHtml({
      clientName: work.client_name,
      bodyMessage,
      includeGreeting: false,
      linkUrl: publicUrl,
      linkLabel: pdfT(locale, 'viewAndValidate'),
      linkHint: pdfT(locale, 'withoutAccount'),
      signature,
      locale,
    });

    const { ok, error, id: resendId } = await sendResendEmail({
      apiKey,
      from: documentsFrom(orgName),
      to: [work.client_email],
      replyTo: org?.email,
      subject,
      html,
    });
    if (!ok) return json({ error }, 502);

    await logEmailMessage(admin, {
      organizationId: work.organization_id,
      kind: 'extra_work',
      documentType: 'extra_work',
      documentId: work.id,
      documentNumber: work.number ?? null,
      toEmail: work.client_email,
      toName: work.client_name ?? null,
      subject,
      resendId,
      sentBy: await callerId(userClient),
    });

    if (work.status === 'draft') {
      await admin.from('extra_works').update({ status: 'sent' }).eq('id', extra_work_id);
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
