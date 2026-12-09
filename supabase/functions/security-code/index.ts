import { createClient } from 'npm:@supabase/supabase-js@2';

// Sends a 6-digit code by e-mail to confirm a sensitive action (changing the
// IBAN, giving a fiduciary access...) for a user without an authenticator
// app. The code is checked by the database (security_verify_code, migration
// 20261209120000_security_step_up.sql). Only a hash is stored; 10 minutes of
// validity, at most 5 codes per hour per user. Self-contained (no ../_shared
// import, see send-ownership-transfer-email).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Locale = 'fr' | 'de' | 'it';

const COPY = {
  subject: { fr: 'Votre code de vérification Cantia : {code}', de: 'Ihr Cantia-Bestätigungscode: {code}', it: 'Il vostro codice di verifica Cantia: {code}' },
  title: { fr: 'Confirmez qu’il s’agit bien de vous', de: 'Bestätigen Sie, dass Sie es sind', it: 'Confermate che siete voi' },
  intro: {
    fr: 'Vous êtes sur le point d’effectuer une action sensible dans Cantia, comme changer l’IBAN de l’entreprise ou donner accès à la comptabilité. Saisissez ce code pour la confirmer :',
    de: 'Sie sind dabei, in Cantia eine heikle Aktion auszuführen, zum Beispiel die IBAN des Unternehmens zu ändern oder Zugriff auf die Buchhaltung zu geben. Geben Sie diesen Code ein, um sie zu bestätigen:',
    it: 'State per eseguire un’azione delicata in Cantia, come cambiare l’IBAN dell’azienda o dare accesso alla contabilità. Inserite questo codice per confermarla:',
  },
  hint: {
    fr: 'Ce code est valable 10 minutes. Si vous n’êtes pas à l’origine de cette demande, ne le communiquez à personne et changez votre mot de passe.',
    de: 'Dieser Code ist 10 Minuten gültig. Wenn Sie diese Anfrage nicht gestellt haben, geben Sie ihn niemandem weiter und ändern Sie Ihr Passwort.',
    it: 'Questo codice è valido 10 minuti. Se non avete fatto voi questa richiesta, non comunicatelo a nessuno e cambiate la password.',
  },
  signature: { fr: 'L’équipe Cantia', de: 'Das Cantia-Team', it: 'Il team Cantia' },
} as const;

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function shell(body: string) {
  const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  return `<div style="background:#F7F1E6;padding:40px 20px;font-family:${font};"><div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #E6D8C2;overflow:hidden;"><div style="padding:24px 32px;background:#16120E;" bgcolor="#16120E"><img src="https://krijilwxhdlzflvnvrtl.supabase.co/storage/v1/object/public/brand/email/logo-on-dark-v1.png" width="170" height="32" alt="Cantia" style="display:block;border:0;height:32px;width:170px;" /></div><div style="padding:32px;">${body}</div></div><p style="max-width:480px;margin:20px auto 0;text-align:center;font-size:12px;color:#6E6151;"><a href="https://cantia.ch" style="color:#A95C30;text-decoration:none;font-weight:600;">cantia.ch</a></p></div>`;
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const token = auth.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'unauthorized' }, 401);
    const url = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: u, error: uErr } = await admin.auth.getUser(token);
    if (uErr || !u?.user?.email) return json({ error: 'unauthorized' }, 401);
    const user = u.user;
    // session_id of this very session: the code only unlocks it.
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const sessionId: string | undefined = payload.session_id;
    if (!sessionId) return json({ error: 'unauthorized' }, 401);

    const { data: factors } = await admin.auth.admin.mfa.listFactors({ userId: user.id });
    if ((factors?.factors ?? []).some((f: any) => f.factor_type === 'totp' && f.status === 'verified')) return json({ error: 'use_totp' }, 409);

    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await admin.from('security_codes').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
    if ((count ?? 0) >= 5) return json({ error: 'too_many' }, 429);

    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
    const { error: insErr } = await admin.from('security_codes').insert({
      user_id: user.id,
      session_id: sessionId,
      code_hash: await sha256(`${code}:${user.id}`),
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    });
    if (insErr) throw insErr;

    const { locale } = (await req.json().catch(() => ({}))) as { locale?: string };
    const l: Locale = locale === 'de' || locale === 'it' ? locale : 'fr';
    const html = shell(`
      <p style="margin:0 0 16px;font-size:22px;font-weight:700;color:#231A12;">${esc(COPY.title[l])}</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#231A12;">${esc(COPY.intro[l])}</p>
      <p style="margin:0 0 20px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#231A12;font-family:Menlo,Consolas,monospace;">${code}</p>
      <p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#6E6151;">${esc(COPY.hint[l])}</p>
      <p style="margin:0;font-size:14px;color:#231A12;">${esc(COPY.signature[l])}</p>`);
    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) return json({ error: 'mail_not_configured' }, 500);
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Cantia <noreply@cantia.ch>', to: [user.email], subject: COPY.subject[l].replace('{code}', code), html }),
    });
    if (!res.ok) {
      console.error('Resend', res.status, await res.text());
      return json({ error: 'send_failed' }, 502);
    }
    return json({ ok: true, email: user.email.replace(/^(.).*(@.*)$/, '$1•••$2') });
  } catch (e) {
    console.error(e);
    return json({ error: String(e instanceof Error ? e.message : e) }, 500);
  }
});
