import { createClient } from 'npm:@supabase/supabase-js@2';

// E-mail alert after a sensitive action (public.security_events, inserted by
// the database triggers of migration 20261209120000_security_step_up.sql and
// posted here by security_event_dispatch with the dispatch secret).
// Recipients: the owner and the administrators of the company, plus the
// person who acted; for the authenticator app, the user alone.
// Self-contained (no ../_shared import, see send-ownership-transfer-email).

type Locale = 'fr' | 'de' | 'it';

const T = {
  iban_changed: {
    subject: { fr: '{org} : l’IBAN de l’entreprise a été modifié', de: '{org}: Die IBAN des Unternehmens wurde geändert', it: '{org}: l’IBAN dell’azienda è stato modificato' },
    body: {
      fr: '{who} a modifié l’IBAN de {org} le {when}. Ancien compte : {before}. Nouveau compte : {after}. Les prochaines QR-factures porteront ce nouveau compte.',
      de: '{who} hat die IBAN von {org} am {when} geändert. Bisheriges Konto: {before}. Neues Konto: {after}. Die nächsten QR-Rechnungen tragen dieses neue Konto.',
      it: '{who} ha modificato l’IBAN di {org} il {when}. Conto precedente: {before}. Nuovo conto: {after}. Le prossime QR-fatture riporteranno questo nuovo conto.',
    },
  },
  fiduciary_invited: {
    subject: { fr: '{org} : une fiduciaire a été invitée', de: '{org}: Eine Treuhand wurde eingeladen', it: '{org}: è stata invitata una fiduciaria' },
    body: {
      fr: '{who} a invité {firm} à accéder à la comptabilité de {org} le {when}.',
      de: '{who} hat {firm} am {when} eingeladen, auf die Buchhaltung von {org} zuzugreifen.',
      it: '{who} ha invitato {firm} ad accedere alla contabilità di {org} il {when}.',
    },
  },
  fiduciary_granted: {
    subject: { fr: '{org} : une fiduciaire a accès à la comptabilité', de: '{org}: Eine Treuhand hat Zugriff auf die Buchhaltung', it: '{org}: una fiduciaria ha accesso alla contabilità' },
    body: {
      fr: '{who} a donné à {firm} l’accès à la comptabilité de {org} le {when}.',
      de: '{who} hat {firm} am {when} Zugriff auf die Buchhaltung von {org} gegeben.',
      it: '{who} ha dato a {firm} l’accesso alla contabilità di {org} il {when}.',
    },
  },
  fiduciary_permissions: {
    subject: { fr: '{org} : les droits d’une fiduciaire ont été étendus', de: '{org}: Die Rechte einer Treuhand wurden erweitert', it: '{org}: i diritti di una fiduciaria sono stati estesi' },
    body: {
      fr: '{who} a étendu les droits de {firm} sur la comptabilité de {org} le {when}.',
      de: '{who} hat die Rechte von {firm} an der Buchhaltung von {org} am {when} erweitert.',
      it: '{who} ha esteso i diritti di {firm} sulla contabilità di {org} il {when}.',
    },
  },
  mfa_enabled: {
    subject: { fr: 'Cantia : application d’authentification activée', de: 'Cantia: Authenticator-App aktiviert', it: 'Cantia: app di autenticazione attivata' },
    body: {
      fr: 'Une application d’authentification a été activée sur votre compte Cantia le {when}. Elle vous sera demandée à chaque connexion.',
      de: 'Am {when} wurde auf Ihrem Cantia-Konto eine Authenticator-App aktiviert. Sie wird bei jeder Anmeldung abgefragt.',
      it: 'Il {when} è stata attivata un’app di autenticazione sul vostro account Cantia. Vi sarà chiesta a ogni accesso.',
    },
  },
  mfa_disabled: {
    subject: { fr: 'Cantia : application d’authentification retirée', de: 'Cantia: Authenticator-App entfernt', it: 'Cantia: app di autenticazione rimossa' },
    body: {
      fr: 'L’application d’authentification a été retirée de votre compte Cantia le {when}. La connexion ne demande plus que votre mot de passe.',
      de: 'Die Authenticator-App wurde am {when} von Ihrem Cantia-Konto entfernt. Die Anmeldung verlangt nur noch Ihr Passwort.',
      it: 'L’app di autenticazione è stata rimossa dal vostro account Cantia il {when}. L’accesso chiede ormai solo la password.',
    },
  },
  company_identity_changed: {
    subject: { fr: '{org} : les données légales de l’entreprise ont été modifiées', de: '{org}: Die rechtlichen Angaben des Unternehmens wurden geändert', it: '{org}: i dati legali dell’azienda sono stati modificati' },
    body: {
      fr: '{who} a modifié {fields} de {org} le {when}. Ces données figurent sur vos devis et vos factures.',
      de: '{who} hat am {when} {fields} von {org} geändert. Diese Angaben stehen auf Ihren Offerten und Rechnungen.',
      it: '{who} ha modificato {fields} di {org} il {when}. Questi dati figurano sui vostri preventivi e sulle vostre fatture.',
    },
  },
  ownership_transfer: {
    subject: { fr: '{org} : un transfert de propriété a été lancé', de: '{org}: Eine Eigentumsübertragung wurde eingeleitet', it: '{org}: è stato avviato un trasferimento di proprietà' },
    body: {
      fr: '{who} a lancé le transfert de la propriété de {org} le {when}. Le transfert n’a lieu que si la personne désignée l’accepte.',
      de: '{who} hat am {when} die Übertragung des Eigentums an {org} eingeleitet. Sie erfolgt erst, wenn die bezeichnete Person sie annimmt.',
      it: '{who} ha avviato il trasferimento della proprietà di {org} il {when}. Avviene solo se la persona designata lo accetta.',
    },
  },
  admin_named: {
    subject: { fr: '{org} : un nouvel administrateur', de: '{org}: Ein neuer Administrator', it: '{org}: un nuovo amministratore' },
    body: {
      fr: '{who} a nommé {name} administrateur de {org} le {when}. Un administrateur a accès à toutes les données et à tous les réglages de l’entreprise.',
      de: '{who} hat {name} am {when} zum Administrator von {org} ernannt. Ein Administrator hat Zugriff auf alle Daten und Einstellungen des Unternehmens.',
      it: '{who} ha nominato {name} amministratore di {org} il {when}. Un amministratore ha accesso a tutti i dati e le impostazioni dell’azienda.',
    },
  },
  fiscal_year_reopened: {
    subject: { fr: '{org} : un exercice comptable a été rouvert', de: '{org}: Ein Geschäftsjahr wurde wieder geöffnet', it: '{org}: un esercizio contabile è stato riaperto' },
    body: {
      fr: '{who} a rouvert l’exercice {period} de {org} le {when}. Ses écritures peuvent de nouveau être modifiées.',
      de: '{who} hat am {when} das Geschäftsjahr {period} von {org} wieder geöffnet. Seine Buchungen können wieder geändert werden.',
      it: '{who} ha riaperto l’esercizio {period} di {org} il {when}. Le sue registrazioni possono di nuovo essere modificate.',
    },
  },
  period_unlocked: {
    subject: { fr: '{org} : une période comptable a été déverrouillée', de: '{org}: Eine Buchungsperiode wurde entsperrt', it: '{org}: un periodo contabile è stato sbloccato' },
    body: {
      fr: '{who} a déverrouillé une période de l’exercice {period} de {org} le {when}. Ses écritures peuvent de nouveau être modifiées.',
      de: '{who} hat am {when} eine Periode des Geschäftsjahres {period} von {org} entsperrt. Ihre Buchungen können wieder geändert werden.',
      it: '{who} ha sbloccato un periodo dell’esercizio {period} di {org} il {when}. Le sue registrazioni possono di nuovo essere modificate.',
    },
  },
  vat_reopened: {
    subject: { fr: '{org} : un décompte TVA a été rouvert', de: '{org}: Eine MWST-Abrechnung wurde wieder geöffnet', it: '{org}: un rendiconto IVA è stato riaperto' },
    body: {
      fr: '{who} a rouvert le décompte TVA {period} de {org} le {when}.',
      de: '{who} hat am {when} die MWST-Abrechnung {period} von {org} wieder geöffnet.',
      it: '{who} ha riaperto il rendiconto IVA {period} di {org} il {when}.',
    },
  },
  payment_file: {
    subject: { fr: '{org} : un fichier de paiement a été créé', de: '{org}: Eine Zahlungsdatei wurde erstellt', it: '{org}: è stato creato un file di pagamento' },
    body: {
      fr: '{who} a créé un fichier de paiement pour la banque de {amount} le {when}, pour {org}.',
      de: '{who} hat am {when} für {org} eine Zahlungsdatei für die Bank über {amount} erstellt.',
      it: '{who} ha creato un file di pagamento per la banca di {amount} il {when}, per {org}.',
    },
  },
  subcontractor_iban: {
    subject: { fr: '{org} : l’IBAN d’un sous-traitant a été modifié', de: '{org}: Die IBAN eines Subunternehmers wurde geändert', it: '{org}: l’IBAN di un subappaltatore è stato modificato' },
    body: {
      fr: '{who} a modifié l’IBAN de {name} le {when}. Ancien compte : {before}. Nouveau compte : {after}. Les prochains paiements iront sur ce compte.',
      de: '{who} hat am {when} die IBAN von {name} geändert. Bisheriges Konto: {before}. Neues Konto: {after}. Die nächsten Zahlungen gehen auf dieses Konto.',
      it: '{who} ha modificato l’IBAN di {name} il {when}. Conto precedente: {before}. Nuovo conto: {after}. I prossimi pagamenti andranno su questo conto.',
    },
  },
  employee_iban: {
    subject: { fr: '{org} : l’IBAN d’un employé a été modifié', de: '{org}: Die IBAN eines Mitarbeitenden wurde geändert', it: '{org}: l’IBAN di un dipendente è stato modificato' },
    body: {
      fr: '{who} a modifié l’IBAN de {name} le {when}. Ancien compte : {before}. Nouveau compte : {after}. Les prochains salaires iront sur ce compte.',
      de: '{who} hat am {when} die IBAN von {name} geändert. Bisheriges Konto: {before}. Neues Konto: {after}. Die nächsten Löhne gehen auf dieses Konto.',
      it: '{who} ha modificato l’IBAN di {name} il {when}. Conto precedente: {before}. Nuovo conto: {after}. I prossimi salari andranno su questo conto.',
    },
  },
  module_locks_changed: {
    subject: { fr: '{org} : les modules verrouillés ont changé', de: '{org}: Die gesperrten Module wurden geändert', it: '{org}: i moduli bloccati sono cambiati' },
    body: {
      fr: '{who} a changé les modules protégés par un code de {org} le {when}. Modules verrouillés désormais : {after_modules}.',
      de: '{who} hat am {when} die mit einem Code geschützten Module von {org} geändert. Jetzt gesperrt: {after_modules}.',
      it: '{who} ha modificato i moduli protetti da un codice di {org} il {when}. Ora bloccati: {after_modules}.',
    },
  },
} as const;

const COMMON = {
  notYou: {
    fr: 'Si vous n’êtes pas au courant de ce changement, contactez-nous sans attendre à info@cantia.ch et changez votre mot de passe.',
    de: 'Wenn Sie von dieser Änderung nichts wissen, kontaktieren Sie uns sofort unter info@cantia.ch und ändern Sie Ihr Passwort.',
    it: 'Se non siete al corrente di questa modifica, contattateci subito a info@cantia.ch e cambiate la password.',
  },
  signature: { fr: 'L’équipe Cantia', de: 'Das Cantia-Team', it: 'Il team Cantia' },
  none: { fr: 'aucun', de: 'keines', it: 'nessuno' },
  someone: { fr: 'Un membre', de: 'Ein Mitglied', it: 'Un membro' },
  firm: { fr: 'une fiduciaire', de: 'eine Treuhand', it: 'una fiduciaria' },
  person: { fr: 'une personne', de: 'eine Person', it: 'una persona' },
  fields: {
    name: { fr: 'le nom', de: 'den Namen', it: 'il nome' },
    ide_number: { fr: 'le numéro IDE', de: 'die UID-Nummer', it: 'il numero IDI' },
    address: { fr: 'l’adresse légale', de: 'die Geschäftsadresse', it: 'l’indirizzo legale' },
  },
  and: { fr: 'et', de: 'und', it: 'e' },
  modules: {
    sales: { fr: 'Devis et factures', de: 'Offerten und Rechnungen', it: 'Preventivi e fatture' },
    finances: { fr: 'Trésorerie et dépenses', de: 'Liquidität und Ausgaben', it: 'Tesoreria e spese' },
    payroll: { fr: 'Salaires', de: 'Löhne', it: 'Salari' },
    accounting: { fr: 'Comptabilité', de: 'Buchhaltung', it: 'Contabilità' },
    documents: { fr: 'Documents', de: 'Dokumente', it: 'Documenti' },
    subcontractors: { fr: 'Sous-traitants', de: 'Subunternehmer', it: 'Subappaltatori' },
  },
} as const;

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function shell(body: string) {
  const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  return `<div style="background:#F7F1E6;padding:40px 20px;font-family:${font};"><div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #E6D8C2;overflow:hidden;"><div style="padding:24px 32px;background:#16120E;" bgcolor="#16120E"><img src="https://krijilwxhdlzflvnvrtl.supabase.co/storage/v1/object/public/brand/email/logo-on-dark-v1.png" width="170" height="32" alt="Cantia" style="display:block;border:0;height:32px;width:170px;" /></div><div style="padding:32px;">${body}</div></div><p style="max-width:480px;margin:20px auto 0;text-align:center;font-size:12px;color:#6E6151;"><a href="https://cantia.ch" style="color:#A95C30;text-decoration:none;font-weight:600;">cantia.ch</a></p></div>`;
}

function listOf(items: string[], l: Locale) {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${COMMON.and[l]} ${items[items.length - 1]}`;
}

function fill(s: string, v: Record<string, string>) {
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  try {
    const secret = Deno.env.get('DISPATCH_SECRET');
    if (!secret || req.headers.get('x-dispatch-secret') !== secret) return json({ error: 'unauthorized' }, 401);
    const { event_id } = await req.json();
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: ev } = await admin.from('security_events').select('*').eq('id', event_id).maybeSingle();
    if (!ev || ev.alerted_at) return json({ ok: true, skipped: true });
    const tpl = (T as any)[ev.kind];
    if (!tpl) return json({ ok: true, skipped: true });

    let org: any = null;
    let recipients: { email: string; locale: Locale }[] = [];
    let who = '';
    const loc = (x: unknown): Locale => (x === 'de' || x === 'it' ? x : 'fr');

    if (ev.organization_id) {
      ({ data: org } = await admin.from('organizations').select('id, name, locale').eq('id', ev.organization_id).single());
      const { data: members } = await admin.from('organization_members').select('user_id, full_name, role, locale').eq('organization_id', ev.organization_id);
      const targets = (members ?? []).filter((m: any) => m.role === 'owner' || m.role === 'admin' || m.user_id === ev.user_id);
      for (const m of targets) {
        const { data } = await admin.auth.admin.getUserById(m.user_id);
        if (data?.user?.email) recipients.push({ email: data.user.email, locale: loc(m.locale || org?.locale) });
        if (m.user_id === ev.user_id) who = m.full_name || data?.user?.email || '';
      }
    } else if (ev.user_id) {
      const { data } = await admin.auth.admin.getUserById(ev.user_id);
      const { data: m } = await admin.from('organization_members').select('locale').eq('user_id', ev.user_id).limit(1).maybeSingle();
      if (data?.user?.email) recipients.push({ email: data.user.email, locale: loc(m?.locale) });
    }
    recipients = recipients.filter((r, i, all) => all.findIndex((x) => x.email === r.email) === i);
    if (!recipients.length) return json({ ok: true, skipped: true });

    const apiKey = Deno.env.get('RESEND_API_KEY');
    if (!apiKey) return json({ error: 'mail_not_configured' }, 500);
    const d = ev.details ?? {};
    for (const r of recipients) {
      const l = r.locale;
      const when = new Date(ev.created_at).toLocaleString(`${l}-CH`, { timeZone: 'Europe/Zurich', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const vars = {
        org: org?.name ?? 'Cantia',
        who: who || COMMON.someone[l],
        when,
        before: d.before ? `IBAN …${d.before}` : COMMON.none[l],
        after: d.after ? `IBAN …${d.after}` : COMMON.none[l],
        firm: d.firm || d.email || COMMON.firm[l],
        name: d.name || d.member || COMMON.person[l],
        fields: listOf((Array.isArray(d.fields) ? d.fields : []).map((f: string) => (COMMON.fields as any)[f]?.[l]).filter(Boolean), l),
        period: [d.start, d.end].filter(Boolean).map((x: string) => new Date(x).toLocaleDateString(`${l}-CH`, { timeZone: 'Europe/Zurich' })).join(' – '),
        after_modules: listOf((Array.isArray(d.after) ? d.after : []).map((m: string) => (COMMON.modules as any)[m]?.[l]).filter(Boolean), l) || COMMON.none[l],
        amount: d.amount != null ? `CHF ${Number(d.amount).toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '',
      };
      const html = shell(`
        <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:#231A12;">${esc(fill(tpl.subject[l], vars))}</p>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#231A12;">${esc(fill(tpl.body[l], vars))}</p>
        <p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#6E6151;">${esc(COMMON.notYou[l])}</p>
        <p style="margin:0;font-size:14px;color:#231A12;">${esc(COMMON.signature[l])}</p>`);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: 'Cantia <noreply@cantia.ch>', reply_to: 'info@cantia.ch', to: [r.email], subject: fill(tpl.subject[l], vars), html }),
      });
      if (!res.ok) console.error('Resend', res.status, await res.text());
    }
    await admin.from('security_events').update({ alerted_at: new Date().toISOString() }).eq('id', ev.id);
    return json({ ok: true, sent: recipients.length });
  } catch (e) {
    console.error(e);
    return json({ error: String(e instanceof Error ? e.message : e) }, 500);
  }
});
