// Renders the Cantia product dossier (« Dossier de présentation », help
// centre > Ressources) to PDF (A4) in French, German and Italian. The texts
// come from the site itself: the five uses of the software and the
// assistant (lib/site/pages.ts) and the plans (lib/site/pricing.ts), so the
// dossier never says more than cantia.ch. The figures of the plans are
// those of the plans table (prices, members, storage, assistant uses):
// update PLANS below when the plans change. The layout is the one of the
// fiduciary and partner guides (docs/fiduciaires/guide.css).
// Usage: node docs/dossier/render.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_PAGES, FAMILY_KEYS } from '../../lib/site/pages.ts';
import { PRICING_COPY } from '../../lib/site/pricing.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DIR = path.dirname(fileURLToPath(import.meta.url));
const FID = path.join(DIR, '../fiduciaires');

// public.plans, December 2026 (solo, equipe, pro).
const PLANS = {
  solo: { monthly: 39, yearly: 374.4, members: 3, gb: 5, ai: 150 },
  equipe: { monthly: 79, yearly: 758.4, members: 10, gb: 15, ai: 600 },
  pro: { monthly: 129, yearly: 1238.4, members: 25, gb: 40, ai: 2000 },
};

const CHROME = {
  fr: {
    file: 'cantia-dossier-presentation-fr.pdf',
    docTitle: 'Cantia · Dossier de présentation',
    running: 'Dossier de présentation',
    coverTitle: 'Dossier de<em>présentation</em>',
    coverSub: 'Le logiciel de gestion des PME suisses : devis, factures QR, projets, planning, heures, salaires, comptabilité et trésorerie.',
    edition: 'Édition décembre 2026',
    welcome: 'Présentation',
    welcomeTitle: 'Un seul outil, du devis au paiement',
    welcomeIntro: 'Cantia réunit dans une même application ce dont une PME suisse a besoin au quotidien : les clients et les devis, les projets et le planning de l’équipe, les rapports, les heures et les salaires, les factures QR, la comptabilité et la trésorerie.',
    welcomeText: 'Les informations saisies une fois servent partout : le devis accepté devient la facture, les heures du projet alimentent les salaires et la rentabilité, les factures et les dépenses nourrissent la comptabilité et la projection de trésorerie. Cantia fonctionne dans le navigateur, sur ordinateur, tablette et téléphone.',
    facts: [
      ['Hébergement', 'Zurich, Suisse'],
      ['Langues', 'Français · Deutsch · Italiano'],
      ['Supports', 'Ordinateur, tablette et téléphone'],
      ['Essai', '14 jours sur chaque formule'],
    ],
    contents: 'Dans ce dossier',
    chapter: 'Chapitre',
    steps: 'Au quotidien',
    good: 'Bon à savoir',
    pricing: 'Tarifs',
    pricingTitle: 'Un prix pour toute l’équipe, pas par personne',
    perMonth: 'CHF / mois',
    yearlyLine: (m) => `ou CHF ${m} / mois en facturation annuelle`,
    members: (m) => `Jusqu’à ${m} personnes`,
    storage: (g) => `${g} Go de stockage`,
    ai: (n) => `${n} utilisations de l’assistant par mois`,
    vat: 'Prix hors TVA.',
    question: 'Une question sur Cantia ou une démonstration ? Écrivez-nous à info@cantia.ch. Nous répondons nous-mêmes, en général dans la journée.',
    team: 'L’équipe Cantia',
    backTitle: 'Essayez Cantia<br>pendant 14 jours.',
    backText: 'Choisissez votre formule, importez vos clients et envoyez votre premier devis le jour même. Nous restons disponibles pour vous aider à démarrer.',
    backSite: 'Site',
    backEmail: 'E-mail',
    backPhone: 'Téléphone',
    backFid: 'Pour votre fiduciaire',
  },
  de: {
    file: 'cantia-dossier-presentation-de.pdf',
    docTitle: 'Cantia · Produktdossier',
    running: 'Produktdossier',
    coverTitle: 'Produkt<em>dossier</em>',
    coverSub: 'Die Verwaltungssoftware für Schweizer KMU: Offerten, QR-Rechnungen, Projekte, Planung, Stunden, Löhne, Buchhaltung und Liquidität.',
    edition: 'Ausgabe Dezember 2026',
    welcome: 'Überblick',
    welcomeTitle: 'Ein Werkzeug, von der Offerte bis zur Zahlung',
    welcomeIntro: 'Cantia vereint in einer Anwendung, was ein Schweizer KMU im Alltag braucht: Kunden und Offerten, Projekte und die Planung des Teams, Rapporte, Stunden und Löhne, QR-Rechnungen, Buchhaltung und Liquidität.',
    welcomeText: 'Einmal erfasste Angaben dienen überall: Die angenommene Offerte wird zur Rechnung, die Stunden des Projekts fliessen in Löhne und Rentabilität, Rechnungen und Ausgaben in die Buchhaltung und die Liquiditätsplanung. Cantia läuft im Browser, auf Computer, Tablet und Handy.',
    facts: [
      ['Hosting', 'Zürich, Schweiz'],
      ['Sprachen', 'Français · Deutsch · Italiano'],
      ['Geräte', 'Computer, Tablet und Handy'],
      ['Testphase', '14 Tage bei jedem Abo'],
    ],
    contents: 'In diesem Dossier',
    chapter: 'Kapitel',
    steps: 'Im Alltag',
    good: 'Gut zu wissen',
    pricing: 'Preise',
    pricingTitle: 'Ein Preis für das ganze Team, nicht pro Person',
    perMonth: 'CHF / Monat',
    yearlyLine: (m) => `oder CHF ${m} / Monat bei jährlicher Abrechnung`,
    members: (m) => `Bis zu ${m} Personen`,
    storage: (g) => `${g} GB Speicher`,
    ai: (n) => `${n} Nutzungen des Assistenten pro Monat`,
    vat: 'Preise exkl. MWST.',
    question: 'Fragen zu Cantia oder eine Vorführung? Schreiben Sie uns an info@cantia.ch. Wir antworten selbst, meist am gleichen Tag.',
    team: 'Das Cantia-Team',
    backTitle: 'Testen Sie Cantia<br>14 Tage lang.',
    backText: 'Wählen Sie Ihr Abo, importieren Sie Ihre Kunden und senden Sie Ihre erste Offerte noch am selben Tag. Wir helfen Ihnen gerne beim Start.',
    backSite: 'Website',
    backEmail: 'E-Mail',
    backPhone: 'Telefon',
    backFid: 'Für Ihren Treuhänder',
  },
  it: {
    file: 'cantia-dossier-presentation-it.pdf',
    docTitle: 'Cantia · Dossier di presentazione',
    running: 'Dossier di presentazione',
    coverTitle: 'Dossier di<em>presentazione</em>',
    coverSub: 'Il software di gestione per le PMI svizzere: preventivi, fatture QR, progetti, pianificazione, ore, salari, contabilità e tesoreria.',
    edition: 'Edizione dicembre 2026',
    welcome: 'Presentazione',
    welcomeTitle: 'Un solo strumento, dal preventivo al pagamento',
    welcomeIntro: 'Cantia riunisce in una sola applicazione ciò di cui una PMI svizzera ha bisogno ogni giorno: clienti e preventivi, progetti e pianificazione del team, rapporti, ore e salari, fatture QR, contabilità e tesoreria.',
    welcomeText: 'I dati inseriti una volta servono ovunque: il preventivo accettato diventa la fattura, le ore del progetto alimentano salari e redditività, fatture e spese confluiscono nella contabilità e nella previsione di tesoreria. Cantia funziona nel browser, su computer, tablet e telefono.',
    facts: [
      ['Hosting', 'Zurigo, Svizzera'],
      ['Lingue', 'Français · Deutsch · Italiano'],
      ['Dispositivi', 'Computer, tablet e telefono'],
      ['Prova', '14 giorni su ogni piano'],
    ],
    contents: 'In questo dossier',
    chapter: 'Capitolo',
    steps: 'Nel quotidiano',
    good: 'Da sapere',
    pricing: 'Prezzi',
    pricingTitle: 'Un prezzo per tutto il team, non per persona',
    perMonth: 'CHF / mese',
    yearlyLine: (m) => `oppure CHF ${m} / mese con fatturazione annuale`,
    members: (m) => `Fino a ${m} persone`,
    storage: (g) => `${g} GB di spazio`,
    ai: (n) => `${n} utilizzi dell’assistente al mese`,
    vat: 'Prezzi IVA esclusa.',
    question: 'Domande su Cantia o una dimostrazione? Scriveteci a info@cantia.ch. Rispondiamo noi stessi, di solito in giornata.',
    team: 'Il team Cantia',
    backTitle: 'Provate Cantia<br>per 14 giorni.',
    backText: 'Scegliete il piano, importate i vostri clienti e inviate il primo preventivo il giorno stesso. Siamo a disposizione per aiutarvi a iniziare.',
    backSite: 'Sito',
    backEmail: 'E-mail',
    backPhone: 'Telefono',
    backFid: 'Per il vostro fiduciario',
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const one = (s) => esc(String(s).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim());
const money = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

function html(locale) {
  const P = SITE_PAGES[locale];
  const R = PRICING_COPY[locale];
  const g = CHROME[locale];
  const prefix = locale === 'fr' ? '' : `/${locale}`;
  let pageNo = 1;
  const page = (body) => {
    pageNo += 1;
    return `<section class="page">
  <div class="head"><img src="logo.png" alt="Cantia"><span>${esc(g.running)}</span></div>
  <div class="body">${body}</div>
  <div class="foot"><span>cantia.ch${prefix}</span><span>${pageNo}</span></div>
</section>`;
  };

  const fams = FAMILY_KEYS.map((k) => P.families[k]);
  const toc = [...fams.map((f) => f.name), P.assistant.name, g.pricing];

  const welcome = page(`
    <div class="kicker">${esc(g.welcome)}</div>
    <h1 class="chap">${esc(g.welcomeTitle)}</h1>
    <p class="intro">${esc(g.welcomeIntro)}</p>
    <p>${esc(g.welcomeText)}</p>
    <table>${g.facts.map(([k, v]) => `<tr><td style="width:48mm" class="muted">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>
    <h3 style="margin-top:7mm">${esc(g.contents)}</h3>
    <table>${toc.map((t, i) => `<tr><td style="width:10mm" class="muted">${i + 1}</td><td>${esc(t)}</td><td class="muted" style="text-align:right">${i + 3}</td></tr>`).join('')}</table>
    <p class="muted" style="margin-top:6mm">${esc(g.question)}</p>
    <p style="margin-top:2mm"><b>${esc(g.team)}</b></p>`);

  const famPages = fams.map((f, i) =>
    page(`
    <div class="kicker">${esc(g.chapter)} ${i + 1} · ${esc(f.name)}</div>
    <h1 class="chap">${one(f.h1Plain)} ${one(f.h1Accent)}</h1>
    <p class="muted" style="font-size:8.4pt;margin:-3mm 0 3mm">${esc(f.tags[0])}</p>
    <p class="intro">${esc(f.lead)}</p>
    <div class="two">
      ${f.tools.map((tl) => `<div class="col"><h3 style="margin:0 0 1.2mm;font-size:10.5pt">${esc(tl.title)}${tl.badge ? ` <span class="pill ext">${esc(tl.badge)}</span>` : ''}</h3><p style="font-size:9.4pt">${esc(tl.text)}</p></div>`).join('')}
    </div>
    <h3>${esc(g.steps)}</h3>
    <ol class="steps">${f.steps.map((s) => `<li><b>${esc(s.title)}</b> ${esc(s.text)}</li>`).join('')}</ol>
    ${f.tools.length > 6 ? '' : `<div class="aside"><b class="t">${esc(f.faq[0].q)}</b>${esc(f.faq[0].a)}</div>`}`),
  );

  const A = P.assistant;
  const assistant = page(`
    <div class="kicker">${esc(g.chapter)} ${fams.length + 1} · ${esc(A.name)}</div>
    <h1 class="chap">${one(A.h1Plain)} ${one(A.h1Accent)}</h1>
    <p class="intro">${esc(A.lead)}</p>
    ${A.uses.map((u) => `<div class="flow" style="grid-template-columns:1fr;margin:0 0 3mm"><div><div class="lab">${esc(u.title.replace(/\.$/, ''))}</div>${esc(u.text)}</div></div>`).join('')}
    <p>${esc(A.usesNote)}</p>
    <div class="aside"><b class="t">${esc(A.calloutStrong)}</b>${esc(A.callout)}</div>`);

  const ids = ['solo', 'equipe', 'pro'];
  const cell = (c) => (c === true ? '<span class="dot"></span>' : c === false ? '<span class="muted">–</span>' : esc(c));
  const rowCells = (r) =>
    r.cells === 'members'
      ? ids.map((id) => esc(String(PLANS[id].members)))
      : r.cells === 'storage'
        ? ids.map((id) => esc(`${PLANS[id].gb} GB`.replace('GB', locale === 'fr' ? 'Go' : 'GB')))
        : r.cells === 'assistant'
          ? ids.map((id) => esc(PLANS[id].ai.toLocaleString('de-CH').replace(/[.,]/g, '’')))
          : r.cells.map(cell);
  const pricing = page(`
    <div class="kicker">${esc(g.chapter)} ${fams.length + 2} · ${esc(g.pricing)}</div>
    <h1 class="chap">${esc(g.pricingTitle)}</h1>
    <p class="intro">${esc(R.lead)}</p>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4mm;margin:2mm 0 4mm">
      ${ids
        .map((id) => {
          const pl = R.plans[id];
          const n = PLANS[id];
          const featured = id === 'equipe';
          return `<div style="border:0.3mm solid ${featured ? 'var(--copper)' : 'var(--line)'};border-radius:2mm;padding:4mm">
          <div class="kicker">${esc(pl.name)}</div>
          <div style="font-size:20pt;font-weight:700;letter-spacing:-.02em;margin-top:1mm">${n.monthly}.–<span style="font-size:8pt;font-weight:400;color:var(--muted)"> ${esc(g.perMonth)}</span></div>
          <div class="muted" style="font-size:7.8pt;line-height:1.35">${esc(g.yearlyLine(money(n.yearly / 12)))}</div>
          <p style="font-size:8.8pt;margin-top:2mm">${esc(pl.text)}</p>
          <ul class="list" style="font-size:8.6pt">${[g.members(n.members), ...pl.lines].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </div>`;
        })
        .join('')}
    </div>
    <p class="muted" style="font-size:8.4pt">${esc(R.proof)} ${esc(g.vat)}</p>
    <div class="aside"><b class="t">${esc(R.calloutStrong)}</b>${esc(g.question)}</div>`);
  const compare = page(`
    <div class="kicker">${esc(g.pricing)}</div>
    <h1 class="chap">${esc(R.compareTitle)}</h1>
    <table style="font-size:8.8pt">
      <tr><th>${esc(R.table.feature)}</th>${ids.map((id) => `<th class="c" style="width:26mm">${esc(R.plans[id].name)}</th>`).join('')}</tr>
      ${R.table.groups
        .map((gr) => `<tr><td colspan="4" style="padding-top:3mm"><b>${esc(gr.title)}</b></td></tr>${gr.rows.map((r) => `<tr><td>${esc(r.label)}</td>${rowCells(r).map((c) => `<td class="c">${c}</td>`).join('')}</tr>`).join('')}`)
        .join('')}
    </table>
    <p class="muted" style="font-size:8.4pt">${esc(g.vat)}</p>`);

  return `<!doctype html>
<html lang="${locale}">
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
    <div class="k">Cantia</div>
    <h1>${g.coverTitle}</h1>
    <div class="sub">${esc(g.coverSub)}</div>
    <div class="meta"><span>cantia.ch${prefix}</span><span>${esc(g.edition)}</span></div>
  </div>
</section>
${welcome}
${famPages.join('\n')}
${assistant}
${pricing}
${compare}
<section class="page back">
  <div class="in">
    <h2>${g.backTitle}</h2>
    <p>${esc(g.backText)}</p>
    <div class="grid">
      <div><small>${esc(g.backSite)}</small><b>cantia.ch${prefix}</b></div>
      <div><small>${esc(g.backEmail)}</small><b>info@cantia.ch</b></div>
      <div><small>${esc(g.backPhone)}</small><b>+41 78 450 14 57</b></div>
      <div><small>${esc(g.backFid)}</small><b>accounting.cantia.ch</b></div>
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
  const tmp = path.join(FID, `_dossier-${locale}.html`);
  fs.writeFileSync(tmp, html(locale));
  const p = await b.newPage();
  await p.goto('file://' + tmp);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => [...document.images].every((i) => i.complete));
  const overflow = await p.evaluate(() =>
    [...document.querySelectorAll('.page')]
      .map((pg, i) => {
        const body = pg.querySelector('.body');
        const foot = pg.querySelector('.foot');
        if (!body || !foot) return 0;
        const last = body.lastElementChild.getBoundingClientRect().bottom;
        return last > foot.getBoundingClientRect().top - 8 ? i + 1 : 0;
      })
      .filter(Boolean),
  );
  if (overflow.length) console.log(locale, 'pages trop longues:', overflow.join(', '));
  await p.pdf({ path: path.join(DIR, g.file), format: 'A4', printBackground: true, preferCSSPageSize: true });
  fs.copyFileSync(path.join(DIR, g.file), path.join(DIR, '../../public', g.file));
  fs.unlinkSync(tmp);
  console.log('pdf ok', g.file);
  await p.close();
}
await b.close();
