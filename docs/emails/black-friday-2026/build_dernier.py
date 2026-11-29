# Black Friday "last day" e-mail (FR/DE/IT), sent Monday 30.11 at 08:00:
# 16 hours left until midnight. Same look as the other Black Friday mails
# (logo on black, white body), plus a dark countdown block on top.
import json
import build

SEND_HOUR = 8
HOURS_LEFT = 24 - SEND_HOUR  # 16

LINK = 'https://cantia.ch{p}/black-friday?utm_source=email&utm_medium=email&utm_campaign=bf2026-dernier-jour'
LOGIN = 'https://app.cantia.ch/login?offer=BF2026&locale={loc}&utm_source=email&utm_medium=email&utm_campaign=bf2026-dernier-jour'
INK, MUTED, FLAME, LINE, BG, NIGHT, FONT, LOGO = build.INK, build.MUTED, build.FLAME, build.LINE, build.BG, build.NIGHT, build.FONT, build.LOGO
ROWS = [('Essentiel', '39.–', '25.–', '-36 %'), ('Équipe', '79.–', '45.–', '-43 %'), ('Entreprise', '129.–', '59.–', '-54 %')]
YEAR = [('Essentiel', '20.–', '240.–'), ('Équipe', '36.–', '432.–'), ('Entreprise', '47.20', '566.40')]

C = {
 'fr': dict(p='',
   subject=f'Cyber Monday : dernier jour, plus que {HOURS_LEFT} heures',
   brand='Cyber Monday',
   preheader='Ce soir à minuit, les prix normaux reviennent. Jusqu’à -54 % à vie sur Cantia, jusqu’à ce soir seulement.',
   tag='Dernier jour', big=f'Plus que {HOURS_LEFT} heures',
   end='Fin ce soir, lundi 30 novembre, à minuit',
   days=['Ven', 'Sam', 'Dim', 'Lun'], today='Aujourd’hui',
   hello='Bonjour,',
   p1='C’est le Cyber Monday, le dernier jour de notre offre. <b>Ce soir à minuit</b>, elle s’arrête et les prix normaux reviennent. Elle ne reviendra pas.',
   p2='Si vous prenez votre abonnement aujourd’hui, ce prix reste le vôtre tant que vous gardez l’abonnement, même quand nos tarifs augmenteront.',
   head=('Plan', 'Prix normal', 'Jusqu’à minuit'), per='par mois, à vie',
   yearT='Encore -20 % en annuel', yearP='Avec l’abonnement annuel, vous économisez encore 20 % sur le prix de l’offre :', yearPer=('par mois', 'par an'),
   cta='J’en profite avant minuit',
   p3='Vous avez déjà un compte : <a href="{login}">connectez-vous ici</a>, les prix de l’offre s’affichent directement.',
   p4='Si Cantia ne vous convient pas, vous êtes remboursé pendant 14 jours, sans justification.',
   p5='Une question avant ce soir ? Répondez simplement à ce mail, nous vous répondons dans la journée.',
   bye='Belle journée,', sign='L’équipe Cantia',
   foot='Pour ne plus recevoir nos offres, répondez « stop ».'),
 'de': dict(p='/de',
   subject=f'Letzter Tag: nur noch {HOURS_LEFT} Stunden',
   preheader='Heute um Mitternacht gelten wieder die normalen Preise. Bis zu -54 % lebenslang auf Cantia, nur noch heute.',
   tag='Letzter Tag', big=f'Nur noch {HOURS_LEFT} Stunden',
   end='Ende heute, Montag, 30. November, um Mitternacht',
   days=['Fr', 'Sa', 'So', 'Mo'], today='Heute',
   hello='Grüezi',
   p1='Heute ist der letzte Tag des Cantia Black Friday. <b>Heute um Mitternacht</b> endet das Angebot, danach gelten wieder die normalen Preise. Es kommt nicht wieder.',
   p2='Wenn Sie Ihr Abo heute abschliessen, bleibt dieser Preis Ihrer, solange Sie das Abo behalten, auch wenn unsere Tarife steigen.',
   head=('Plan', 'Normalpreis', 'Bis Mitternacht'), per='pro Monat, lebenslang',
   yearT='Jährlich nochmals -20 %', yearP='Mit dem Jahresabo sparen Sie nochmals 20 % auf den Black-Friday-Preis:', yearPer=('pro Monat', 'pro Jahr'),
   cta='Jetzt vor Mitternacht profitieren',
   p3='Sie haben schon ein Konto: <a href="{login}">Hier anmelden</a>, die Black-Friday-Preise erscheinen direkt.',
   p4='Passt Cantia nicht, erhalten Sie Ihr Geld innerhalb von 14 Tagen zurück, ohne Begründung.',
   p5='Eine Frage vor heute Abend? Antworten Sie einfach auf diese E-Mail, wir antworten Ihnen noch heute.',
   bye='Freundliche Grüsse', sign='Ihr Cantia-Team',
   foot='Um keine Angebote mehr zu erhalten, antworten Sie mit «Stopp».'),
 'it': dict(p='/it',
   subject=f'Ultimo giorno: mancano solo {HOURS_LEFT} ore',
   preheader='Stasera a mezzanotte tornano i prezzi normali. Fino a -54 % a vita su Cantia, solo fino a stasera.',
   tag='Ultimo giorno', big=f'Mancano {HOURS_LEFT} ore',
   end='Fine stasera, lunedì 30 novembre, a mezzanotte',
   days=['Ven', 'Sab', 'Dom', 'Lun'], today='Oggi',
   hello='Buongiorno,',
   p1='Oggi è l’ultimo giorno del Black Friday di Cantia. <b>Stasera a mezzanotte</b> l’offerta finisce e tornano i prezzi normali. Non tornerà.',
   p2='Se sottoscrive l’abbonamento oggi, questo prezzo resta suo finché mantiene l’abbonamento, anche quando le nostre tariffe aumenteranno.',
   head=('Piano', 'Prezzo normale', 'Fino a mezzanotte'), per='al mese, a vita',
   yearT='Ancora -20 % in annuale', yearP='Con l’abbonamento annuale risparmia ancora il 20 % sul prezzo Black Friday:', yearPer=('al mese', 'all’anno'),
   cta='Approfitto prima di mezzanotte',
   p3='Ha già un account: <a href="{login}">acceda qui</a>, i prezzi Black Friday appaiono direttamente.',
   p4='Se Cantia non fa per lei, viene rimborsato entro 14 giorni, senza giustificazioni.',
   p5='Una domanda prima di stasera? Risponda semplicemente a questa e-mail, le rispondiamo in giornata.',
   bye='Cordiali saluti,', sign='Il team Cantia',
   foot='Per non ricevere più le nostre offerte, risponda «stop».'),
}


def days_row(c):
    cells = ''
    for i, d in enumerate(c['days']):
        last = i == len(c['days']) - 1
        if last:
            cells += (f'<td width="25%" align="center" style="padding:0 3px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
                      f'<tr><td align="center" style="background:{FLAME};border-radius:8px;padding:9px 2px;font-size:13px;font-weight:800;color:#ffffff;">{d}</td></tr>'
                      f'<tr><td align="center" style="padding:6px 0 0;font-size:11px;font-weight:700;color:{FLAME};">{c["today"]}</td></tr></table></td>')
        else:
            cells += (f'<td width="25%" align="center" style="padding:0 3px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
                      f'<tr><td align="center" style="background:#1c1d18;border:1px solid #2a2b25;border-radius:8px;padding:8px 2px;font-size:13px;font-weight:600;color:#6f7168;"><s>{d}</s></td></tr>'
                      f'<tr><td style="padding:6px 0 0;font-size:11px;">&nbsp;</td></tr></table></td>')
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0;"><tr>{cells}</tr></table>'


def html(loc):
    c = C[loc]
    link = LINK.format(p=c['p'])
    login = LOGIN.format(loc=loc)
    para = lambda t, extra='': f'<p style="margin:0 0 16px;font-size:16px;line-height:25px;color:{INK};{extra}">{t}</p>'
    rows = ''.join(
        f'<tr><td style="padding:13px 0;border-top:1px solid {LINE};font-size:16px;color:{INK};font-weight:600;">{n}'
        f'<br><span style="display:inline-block;margin-top:3px;padding:1px 7px;border-radius:999px;background:#fff1ea;color:{FLAME};font-size:11px;font-weight:800;">{pct}</span></td>'
        f'<td align="right" style="padding:13px 0;border-top:1px solid {LINE};font-size:14px;color:{MUTED};"><s>CHF {a}</s></td>'
        f'<td align="right" style="padding:13px 0 13px 14px;border-top:1px solid {LINE};font-size:20px;color:{FLAME};font-weight:800;white-space:nowrap;">CHF {b}</td></tr>'
        for n, a, b, pct in ROWS)
    year = ''.join(
        f'<tr><td style="padding:5px 0;font-size:14px;color:{INK};font-weight:600;">{n}</td><td align="right" style="padding:5px 0;font-size:15px;color:{INK};font-weight:800;white-space:nowrap;">CHF {m} <span style="font-weight:400;color:{MUTED};font-size:13px;">{c["yearPer"][0]}</span></td></tr>'
        f'<tr><td></td><td align="right" style="padding:0 0 4px;font-size:12px;color:{MUTED};">CHF {y} {c["yearPer"][1]}</td></tr>'
        for n, m, y in YEAR)
    return f"""<!doctype html>
<html lang="{loc}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>{c['subject']}</title>
<style>
  body{{margin:0;padding:0;-webkit-text-size-adjust:100%;}}
  a{{color:{FLAME};}}
  @media only screen and (max-width:600px){{
    .wrap{{padding:14px 8px !important;}}
    .pad{{padding-left:22px !important;padding-right:22px !important;}}
    .big{{font-size:34px !important;line-height:40px !important;}}
    .btn,.btn a{{display:block !important;width:100% !important;text-align:center !important;box-sizing:border-box;}}
    .logo{{width:150px !important;height:auto !important;}}
  }}
</style>
</head>
<body style="margin:0;padding:0;background:{BG};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">{c['preheader']}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{BG};">
<tr><td align="center" class="wrap" style="padding:28px 14px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid {LINE};font-family:{FONT};">
    <tr><td class="pad" style="background:{NIGHT};padding:24px 32px 0;" bgcolor="{NIGHT}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td><a href="https://cantia.ch" style="text-decoration:none;"><img class="logo" src="{LOGO}" width="170" height="32" alt="Cantia" style="display:block;border:0;width:170px;height:32px;color:#ffffff;font-size:20px;font-weight:700;"></a></td>
        <td align="right" style="font-size:12px;font-weight:700;letter-spacing:1px;color:{FLAME};white-space:nowrap;">{c.get('brand', 'Black Friday')}</td>
      </tr></table>
    </td></tr>
    <tr><td class="pad" style="background:{NIGHT};padding:34px 32px 30px;border-bottom:3px solid {FLAME};" bgcolor="{NIGHT}">
      <p style="margin:0 0 10px;font-size:13px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:{FLAME};">&#9679; {c['tag']}</p>
      <p class="big" style="margin:0 0 10px;font-size:40px;line-height:46px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">{c['big']}</p>
      <p style="margin:0;font-size:15px;line-height:22px;color:#b9bab2;">{c['end']}</p>
      {days_row(c)}
    </td></tr>
    <tr><td class="pad" style="padding:30px 32px 8px;">
      {para(c['hello'])}
      {para(c['p1'])}
      {para(c['p2'])}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 4px;">
        <tr><td style="padding:0 0 8px;font-size:12px;color:{MUTED};">{c['head'][0]}</td>
            <td align="right" style="padding:0 0 8px;font-size:12px;color:{MUTED};">{c['head'][1]}</td>
            <td align="right" style="padding:0 0 8px 14px;font-size:12px;color:{FLAME};font-weight:700;white-space:nowrap;">{c['head'][2]}</td></tr>
        {rows}
      </table>
      <p style="margin:0 0 20px;font-size:13px;color:{MUTED};text-align:right;">{c['per']}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;background:#fff4ee;border:1px solid #ffd2bf;border-radius:12px;">
        <tr><td style="padding:16px 18px 6px;font-size:15px;font-weight:800;color:{FLAME};">{c['yearT']}</td></tr>
        <tr><td style="padding:0 18px 8px;font-size:14px;line-height:21px;color:{INK};">{c['yearP']}</td></tr>
        <tr><td style="padding:0 18px 14px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{year}</table></td></tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
        <tr><td align="center" style="background:{FLAME};border-radius:10px;">
          <a href="{link}" style="display:block;padding:17px 24px;font-size:17px;font-weight:800;color:#ffffff;text-decoration:none;border-radius:10px;">{c['cta']} &rarr;</a>
        </td></tr>
      </table>
      {para(c['p3'].replace('{login}', login), f'color:{MUTED};font-size:14px;line-height:22px;')}
      {para(c['p4'])}
      {para(c['p5'])}
      {para(c['bye'] + '<br>' + c['sign'], 'margin-bottom:28px;')}
    </td></tr>
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:{FONT};">
    <tr><td class="pad" style="padding:16px 32px;font-size:12px;line-height:18px;color:{MUTED};text-align:center;">{c['foot']}</td></tr>
  </table>
</td></tr>
</table>
</body>
</html>
"""


def text(loc):
    import re, html as h
    c = C[loc]
    s = lambda t: h.unescape(re.sub('<[^>]+>', '', t))
    L = [f"{c['tag'].upper()} : {c['big']}" if loc == 'fr' else f"{c['tag'].upper()}: {c['big']}", c['end'], '', c['hello'], '', s(c['p1']), '', s(c['p2']), '']
    L += [f"- {n} : CHF {b} au lieu de CHF {a} ({p})" if loc == 'fr' else f"- {n}: CHF {b} ({c['head'][1]} CHF {a}, {p})" for n, a, b, p in ROWS]
    L += [f"({c['per']})", '', c['yearT'], c['yearP']]
    L += [f"- {n} : CHF {m} {c['yearPer'][0]} (CHF {y} {c['yearPer'][1]})" for n, m, y in YEAR]
    L += ['', f"{c['cta']} : {LINK.format(p=c['p'])}", '', s(c['p3'].replace('{login}', '')) + ' ' + LOGIN.format(loc=loc), '',
          s(c['p4']), '', s(c['p5']), '', c['bye'], c['sign'], '', '--', s(c['foot'])]
    return '\n'.join(L) + '\n'


if __name__ == '__main__':
    meta = {}
    for loc in C:
        open(f'black-friday-dernier-jour-{loc}.html', 'w').write(html(loc))
        open(f'black-friday-dernier-jour-{loc}.txt', 'w').write(text(loc))
        meta[loc] = {'subject': C[loc]['subject'], 'preheader': C[loc]['preheader']}
    json.dump(meta, open('objets-dernier-jour.json', 'w'), ensure_ascii=False, indent=1)
    print('ok')
