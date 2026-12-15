// Renders the Cantia Partners guide to PDF (A4) in French, German and
// Italian. Every text of the programme comes from the page itself
// (lib/partners/landingCopy.ts), so the guide never says more than
// partners.cantia.ch. The layout reuses the fiduciary guide's stylesheet
// (docs/fiduciaires/guide.css). Each PDF is copied to public/, where the
// partners page offers it in the visitor's language.
// Usage: node docs/partenaires/render.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANDING_COPY, CONTACT_EMAIL } from '../../lib/partners/landingCopy.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DIR = path.dirname(fileURLToPath(import.meta.url));
const FID = path.join(DIR, '../fiduciaires');

const CHROME = {
  fr: {
    file: 'cantia-partners-guide-partenaire.pdf',
    lang: 'fr',
    docTitle: 'Cantia Partners · Guide du partenaire',
    running: 'Guide du partenaire',
    coverTitle: 'Guide du<em>partenaire</em>',
    coverSub: 'Le programme, les rôles, les engagements de chacun et la façon dont un partenariat commence.',
    edition: 'Édition décembre 2026',
    welcome: 'Bienvenue',
    contents: 'Dans ce guide',
    chapter: 'Chapitre',
    question: 'Une question en lisant ce guide ? Écrivez-nous à {email}. Nous répondons nous-mêmes, en général dans la journée.',
    team: 'L’équipe Cantia',
    who: 'Pour qui',
    partnerSide: 'Ce que le partenaire apporte',
    charterIntro: 'Chaque partenariat est consigné par écrit dans l’espace partenaire. Voici à quoi ressemble ce cadre, sur un exemple fictif.',
    fictitious: 'Exemple fictif. Les conditions réelles sont propres à chaque partenaire.',
    faq: 'Questions fréquentes',
    backSpace: 'Espace partenaire',
    backEmail: 'E-mail',
    backPhone: 'Téléphone',
    backSite: 'Le logiciel de vos clients',
  },
  de: {
    file: 'cantia-partners-leitfaden-partner.pdf',
    lang: 'de',
    docTitle: 'Cantia Partners · Leitfaden für Partner',
    running: 'Leitfaden für Partner',
    coverTitle: 'Leitfaden<em>für Partner</em>',
    coverSub: 'Das Programm, die Rollen, die Verpflichtungen beider Seiten und wie eine Partnerschaft beginnt.',
    edition: 'Ausgabe Dezember 2026',
    welcome: 'Willkommen',
    contents: 'In diesem Leitfaden',
    chapter: 'Kapitel',
    question: 'Fragen beim Lesen? Schreiben Sie uns an {email}. Wir antworten selbst, meist am gleichen Tag.',
    team: 'Das Cantia-Team',
    who: 'Für wen',
    partnerSide: 'Was der Partner einbringt',
    charterIntro: 'Jede Partnerschaft wird im Partnerbereich schriftlich festgehalten. So sieht dieser Rahmen aus, an einem fiktiven Beispiel.',
    fictitious: 'Fiktives Beispiel. Die tatsächlichen Konditionen gelten für jeden Partner einzeln.',
    faq: 'Häufige Fragen',
    backSpace: 'Partnerbereich',
    backEmail: 'E-Mail',
    backPhone: 'Telefon',
    backSite: 'Die Software Ihrer Kunden',
  },
  it: {
    file: 'cantia-partners-guida-partner.pdf',
    lang: 'it',
    docTitle: 'Cantia Partners · Guida del partner',
    running: 'Guida del partner',
    coverTitle: 'Guida<em>del partner</em>',
    coverSub: 'Il programma, i ruoli, gli impegni di ciascuno e il modo in cui inizia una partnership.',
    edition: 'Edizione dicembre 2026',
    welcome: 'Benvenuti',
    contents: 'In questa guida',
    chapter: 'Capitolo',
    question: 'Una domanda leggendo questa guida? Scriveteci a {email}. Rispondiamo noi stessi, di solito in giornata.',
    team: 'Il team Cantia',
    who: 'Per chi',
    partnerSide: 'Cosa porta il partner',
    charterIntro: 'Ogni partnership è messa per iscritto nello spazio partner. Ecco come si presenta questo quadro, su un esempio fittizio.',
    fictitious: 'Esempio fittizio. Le condizioni reali sono proprie di ogni partner.',
    faq: 'Domande frequenti',
    backSpace: 'Spazio partner',
    backEmail: 'E-mail',
    backPhone: 'Telefono',
    backSite: 'Il software dei vostri clienti',
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const oneLine = (s) => esc(s.replace(/\n/g, ' '));

function html(locale) {
  const c = LANDING_COPY[locale];
  const g = CHROME[locale];
  let pageNo = 1;
  const page = (body) => {
    pageNo += 1;
    return `<section class="page">
  <div class="head"><img src="logo.png" alt="Cantia"><span>${esc(g.running)}</span></div>
  <div class="body">${body}</div>
  <div class="foot"><span>Cantia Partners</span><span>${pageNo}</span></div>
</section>`;
  };
  const chapters = [c.kinds.eyebrow, c.commitments.eyebrow, c.products.eyebrow, c.process.eyebrow, c.faq.title];
  const kicker = (i) => `<div class="kicker">${esc(g.chapter)} ${i}</div>`;
  const prefix = locale === 'fr' ? '' : `/${locale}`;

  const welcome = page(`
    <div class="kicker">${esc(g.welcome)}</div>
    <h1 class="chap">${oneLine(c.hero.title)}</h1>
    <p class="intro">${esc(c.hero.text)}</p>
    <h3>${oneLine(c.honest.title)}</h3>
    <p>${esc(c.honest.text)}</p>
    <table>${c.honest.facts.map((f) => `<tr><td style="width:48mm" class="muted">${esc(f.k)}</td><td><b>${esc(f.v)}</b></td></tr>`).join('')}</table>
    <h3 style="margin-top:7mm">${esc(g.contents)}</h3>
    <table>${chapters.map((t, i) => `<tr><td style="width:10mm" class="muted">${i + 1}</td><td>${esc(t)}</td><td class="muted" style="text-align:right">${i + 3}</td></tr>`).join('')}</table>
    <p class="muted" style="margin-top:6mm">${esc(g.question.replace('{email}', CONTACT_EMAIL))}</p>
    <p style="margin-top:2mm"><b>${esc(g.team)}</b></p>`);

  const kinds = page(`
    ${kicker(1)}
    <h1 class="chap">${oneLine(c.kinds.title)}</h1>
    <p class="intro">${esc(c.kinds.text)}</p>
    ${c.kinds.items
      .map(
        (k) => `<div class="flow" style="grid-template-columns:42mm 1fr 1fr;margin:0 0 4mm">
      <div style="border:none;padding:4mm 0"><div class="lab">${esc(k.name)}</div><span class="muted">${esc(k.who)}</span></div>
      <div><div class="lab">${esc(c.kinds.you)}</div>${esc(k.you)}</div>
      <div><div class="lab">${esc(c.kinds.us)}</div>${esc(k.us)}</div>
    </div>`,
      )
      .join('')}`);

  const partnerRow = c.charter.rows[2];
  const commitments = page(`
    ${kicker(2)}
    <h1 class="chap">${oneLine(c.commitments.title)}</h1>
    <div class="two" style="margin-top:6mm">
      ${c.commitments.items.map((i) => `<div class="col"><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p></div>`).join('')}
    </div>
    <div class="aside"><b class="t">${esc(g.partnerSide)}</b>${partnerRow.v.map(esc).join('. ')}.</div>
    <h3>${esc(c.charter.title)}</h3>
    <p>${esc(g.charterIntro)}</p>
    <table>
      <tr><th style="width:52mm">${esc(c.charter.partner)}</th><th>${esc(c.charter.partnerMeta)}</th></tr>
      ${c.charter.rows.map((r) => `<tr><td><b>${esc(r.k)}</b></td><td>${r.v.map(esc).join('<br>')}</td></tr>`).join('')}
    </table>
    <p class="cap">${esc(g.fictitious)}</p>`);

  const products = page(`
    ${kicker(3)}
    <h1 class="chap">${oneLine(c.products.title)}</h1>
    <div class="two" style="margin-top:6mm">
      ${c.products.items
        .map(
          (p) => `<div class="col" style="border:0.3mm solid var(--line);border-radius:2mm;padding:5mm">
        <div class="kicker">${esc(p.who)}</div>
        <h3 style="margin-top:2mm">${esc(p.name)}</h3>
        <p>${esc(p.text)}</p>
        <ul class="list">${p.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>`,
        )
        .join('')}
    </div>
    <div class="aside"><b class="t">${esc(c.commitments.items[3].title)}</b>${esc(c.commitments.items[3].text)}</div>`);

  const process = page(`
    ${kicker(4)}
    <h1 class="chap">${oneLine(c.process.title)}</h1>
    <ol class="steps" style="margin-top:6mm">${c.process.items.map((s) => `<li><b>${esc(s.title)}</b><br>${esc(s.text)}</li>`).join('')}</ol>
    <div class="aside"><b class="t">${esc(c.hero.note)}</b>${esc(c.faq.items[1].a)}</div>
    <h3>${esc(c.terms.title)}</h3>
    <p>${esc(c.terms.text)}</p>
    <ul class="list">${c.terms.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`);

  const faq = page(`
    ${kicker(5)}
    <h1 class="chap">${esc(c.faq.title)}</h1>
    <table style="margin-top:5mm">${c.faq.items.map((f) => `<tr><td style="width:62mm"><b>${esc(f.q)}</b></td><td>${esc(f.a)}</td></tr>`).join('')}</table>`);

  return `<!doctype html>
<html lang="${g.lang}">
<head>
<meta charset="utf-8">
<title>${esc(g.docTitle)}</title>
<link rel="stylesheet" href="fonts/fonts.css">
<link rel="stylesheet" href="guide.css">
</head>
<body>
<section class="page cover">
  <div class="in">
    <img src="logo.png" alt="Cantia">
    <div class="rule"></div>
    <div class="k">Cantia Partners</div>
    <h1>${g.coverTitle}</h1>
    <div class="sub">${esc(g.coverSub)}</div>
    <div class="meta"><span>partners.cantia.ch${prefix}</span><span>${esc(g.edition)}</span></div>
  </div>
</section>
${welcome}
${kinds}
${commitments}
${products}
${process}
${faq}
<section class="page back">
  <div class="in">
    <h2>${oneLine(c.final.title)}</h2>
    <p>${esc(c.final.text)}</p>
    <div class="grid">
      <div><small>${esc(g.backSpace)}</small><b>partners.cantia.ch</b></div>
      <div><small>${esc(g.backEmail)}</small><b>${esc(CONTACT_EMAIL)}</b></div>
      <div><small>${esc(g.backPhone)}</small><b>+41 78 450 14 57</b></div>
      <div><small>${esc(g.backSite)}</small><b>cantia.ch</b></div>
    </div>
    <div class="mark"><img src="logo.png" alt="Cantia"></div>
  </div>
</section>
</body>
</html>`;
}

const b = await chromium.launch();
for (const locale of ['fr', 'de', 'it']) {
  const g = CHROME[locale];
  // Written next to the fiduciary guide so the fonts, stylesheet and logo resolve.
  const tmp = path.join(FID, `_partners-${locale}.html`);
  fs.writeFileSync(tmp, html(locale));
  const p = await b.newPage();
  await p.goto('file://' + tmp);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => [...document.images].every((i) => i.complete));
  const overflow = await p.evaluate(() => [...document.querySelectorAll('.page .body')].map((el, i) => (el.scrollHeight > el.parentElement.clientHeight - 40 ? i + 2 : 0)).filter(Boolean));
  if (overflow.length) console.log(locale, 'pages trop longues:', overflow.join(', '));
  await p.pdf({ path: path.join(DIR, g.file), format: 'A4', printBackground: true, preferCSSPageSize: true });
  fs.copyFileSync(path.join(DIR, g.file), path.join(DIR, '../../public', g.file));
  fs.unlinkSync(tmp);
  console.log('pdf ok', g.file);
  await p.close();
}
await b.close();
