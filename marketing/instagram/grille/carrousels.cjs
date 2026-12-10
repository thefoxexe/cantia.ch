// The nine Instagram carousels that go with the profile grid (build.cjs, v3).
// Slide 1 of each carousel is the grid cover (out/post-N.jpg). The slides
// after it show the same feature in more detail, then a closing slide.
//   NODE_PATH=$(npm root -g) node marketing/instagram/grille/build.cjs
//   NODE_PATH=$(npm root -g) node marketing/instagram/grille/carrousels.cjs
// Output: out/carrousel-N/slide-1.jpg … and out/carrousel-N/apercu.jpg.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const f = (p) => `file://${path.join(R, p)}`;
const D = { src: (n) => f(`marketing/ecrans-app/fr-desk-${n}.jpg`), w: 1600 };

const CREAM = { bg: '#f6f4ef', ink: '#1f1a17', muted: '#5c534c', mark: 'mark.png' };
const COPPER = { bg: '#a65d36', ink: '#ffffff', muted: '#f6e7da', mark: 'mark-white.png' };
const INK = { bg: '#1f1a17', ink: '#ffffff', muted: '#cfc6bd', mark: 'mark-white.png' };

// A crop shows the region [x, y, w, h] (source pixels) of an image of width sw.
const crop = (src, sw, x, y, w, h) => ({ type: 'crop', src, sw, x, y, w, h });
const desk = (n, x, y, w, h) => crop(D.src(n), D.w, x, y, w, h);
const doc = (p, from = 'top') => ({ type: 'doc', src: f(p), from });

const CAROUSELS = [
  { theme: CREAM, label: 'Devis', slides: [
    { text: 'Dictez les positions, le devis se remplit.', vis: desk('devis_new', 300, 230, 760, 780) },
    { text: 'Envoyé par e-mail ou par un lien.', vis: desk('devis_d1', 300, 60, 760, 540) },
    { text: 'Le client signe en ligne.', vis: doc('public/showcase/devis-signe.webp', 'bottom') },
  ] },
  { theme: COPPER, label: 'Planning', slides: [
    { text: 'Chaque personne, chaque jour.', vis: desk('planning', 300, 120, 820, 700) },
    { text: 'Votre journée dès l’ouverture.', vis: desk('home', 300, 80, 640, 900) },
    { text: 'Le planning de chantier en PDF.', vis: crop(f('public/showcase/planning-chantier.webp'), 2620, 0, 0, 2620, 1853) },
  ] },
  { theme: CREAM, label: 'Factures', slides: [
    { text: 'Envoyée par e-mail ou par un lien.', vis: desk('devis_factures_f1', 300, 60, 760, 560) },
    { text: 'En français, en allemand ou en italien.', vis: desk('devis_factures_f1', 310, 632, 620, 115) },
    { text: 'Le bulletin QR, prêt à scanner.', vis: crop(f('assets/marketing/site/facture-qr-section.jpg'), 1400, 0, 0, 1400, 713) },
  ] },
  { theme: COPPER, label: 'Sur le terrain', slides: [
    { text: 'Tout le chantier sur une seule page.', vis: desk('chantiers_p1', 300, 60, 820, 900) },
    { text: 'Un rapport de chantier en PDF.', vis: doc('public/showcase/rapport-chantier.webp') },
    { text: 'Les travaux en plus, signés par le client.', vis: desk('chantiers_p1_travaux-supplementaires', 300, 60, 900, 620) },
  ] },
  { theme: INK, label: 'Cantia', slides: [
    { text: 'Devis, planning, heures, factures et salaires au même endroit.', vis: desk('home', 0, 0, 1600, 1125) },
    { text: 'Vos données restent en Suisse, hébergées à Zurich.', big: true },
    { text: 'En français, en allemand et en italien.', big: true },
  ] },
  { theme: COPPER, label: 'Heures', slides: [
    { text: 'Dictez une entrée, elle se range seule.', vis: desk('rh', 900, 340, 680, 520) },
    { text: 'Les heures de toute l’équipe.', vis: desk('rh', 300, 100, 900, 900) },
    { text: 'Un export par semaine ou par mois.', vis: desk('rh', 900, 830, 680, 290) },
  ] },
  { theme: CREAM, label: 'Salaires', slides: [
    { text: 'AVS, AC, LPP et LAA déduits.', vis: crop(f('public/showcase/fiche-salaire.webp'), 1429, 40, 560, 1369, 760) },
    { text: 'Le certificat de salaire en fin d’année.', vis: doc('public/showcase/certificat-salaire.webp') },
  ] },
  { theme: COPPER, label: 'Trésorerie', slides: [
    { text: 'Le solde aujourd’hui, dans 30 et dans 90 jours.', vis: desk('tresorerie', 300, 100, 990, 600) },
    { text: 'Prévenu avant que le solde passe sous zéro.', vis: desk('tresorerie', 300, 400, 1000, 640) },
  ] },
  { theme: CREAM, label: 'Rentabilité', slides: [
    { text: 'Devis, matériel et heures, comparés.', vis: desk('chantiers_p1_profitability', 400, 80, 1100, 560) },
    { text: 'Chaque dépense notée sur le chantier.', vis: desk('chantiers_p1_profitability', 400, 580, 1100, 520) },
  ] },
];

const BASE = `
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin.woff2')})}
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin-ext.woff2')});unicode-range:U+0100-024F}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1440px;position:relative;overflow:hidden;font-family:DM,sans-serif}
.label{position:absolute;left:84px;top:96px;font-size:34px;font-weight:500}
.mk{position:absolute;right:84px;top:88px;height:52px}
.text{position:absolute;left:84px;top:156px;width:880px;font-size:72px;line-height:1.08;letter-spacing:-2.2px;font-weight:500}
.big{position:absolute;left:84px;right:84px;top:50%;transform:translateY(-50%);font-size:96px;line-height:1.05;letter-spacing:-3px;font-weight:500}
.crop{position:absolute;left:84px;width:912px;top:480px;background-color:#fff;background-repeat:no-repeat;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.16)}
.doc{position:absolute;left:150px;right:150px;top:480px;bottom:-40px;background-color:#fff;background-repeat:no-repeat;background-size:780px auto;border-radius:6px;box-shadow:0 24px 60px rgba(0,0,0,.14)}
.doc.bottom{top:-40px;bottom:auto;height:900px;background-position:bottom;top:auto;bottom:120px}
`;

function themed(t) {
  return `body{background:${t.bg};color:${t.ink}}.label{color:${t.muted}}`;
}

function visual(v) {
  if (!v) return '';
  if (v.type === 'doc') {
    return v.from === 'bottom'
      ? `<div class="doc" style="background-image:url('${v.src}');background-position:center bottom;top:480px;bottom:120px"></div>`
      : `<div class="doc" style="background-image:url('${v.src}')"></div>`;
  }
  const s = 912 / v.w;
  const h = Math.min(v.h * s, 1440 - 480 - 60);
  return `<div class="crop" style="height:${h}px;background-image:url('${v.src}');background-size:${v.sw * s}px auto;background-position:${-v.x * s}px ${-v.y * s}px"></div>`;
}

function slide(c, s) {
  const head = `<div class="label">${c.label}</div><img class="mk" src="${f(`assets/brand/${c.theme.mark}`)}">`;
  const body = s.big ? `<div class="big">${s.text}</div>` : `<div class="text">${s.text}</div>${visual(s.vis)}`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE}${themed(c.theme)}</style></head><body>${head}${body}</body></html>`;
}

function closing(c) {
  const t = c.theme;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE}${themed(t)}
.m{position:absolute;left:84px;top:300px;width:170px}
.h{position:absolute;left:84px;top:560px;width:900px;font-size:96px;line-height:1.05;letter-spacing:-3px;font-weight:500}
.p{position:absolute;left:84px;top:800px;width:880px;font-size:40px;line-height:1.35;color:${t.muted}}
.u{position:absolute;left:84px;bottom:110px;font-size:44px;font-weight:500}
</style></head><body>
<img class="m" src="${f(`assets/brand/${t === CREAM ? 'mark.png' : 'mark-white.png'}`)}">
<div class="h">Essayez Cantia pendant 14&nbsp;jours.</div>
<div class="p">Rien n’est débité pendant l’essai. Logiciel suisse, données hébergées à&nbsp;Zurich.</div>
<div class="u">cantia.ch</div>
</body></html>`;
}

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1080, height: 1440 } });
  for (let i = 0; i < CAROUSELS.length; i++) {
    const c = CAROUSELS[i];
    const dir = path.join(OUT, `carrousel-${i + 1}`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(OUT, `post-${i + 1}.jpg`), path.join(dir, 'slide-1.jpg'));
    const pages = [...c.slides.map((s) => slide(c, s)), closing(c)];
    for (let k = 0; k < pages.length; k++) {
      const tmp = path.join(dir, 'tmp.html');
      fs.writeFileSync(tmp, pages[k]);
      await pg.goto(`file://${tmp}`, { waitUntil: 'load' });
      await pg.evaluate(() => document.fonts.ready);
      await pg.screenshot({ path: path.join(dir, `slide-${k + 2}.jpg`), type: 'jpeg', quality: 92 });
      fs.unlinkSync(tmp);
    }
    const n = pages.length + 1;
    const tiles = [...Array(n)].map((_, k) => `<img src="file://${path.join(dir, `slide-${k + 1}.jpg`)}">`).join('');
    await pg.setViewportSize({ width: 360 * n + 8 * (n - 1), height: 480 });
    await pg.setContent(`<style>body{margin:0;background:#fff}div{display:flex;gap:8px}img{width:360px;display:block}</style><div>${tiles}</div>`);
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: path.join(dir, 'apercu.jpg'), type: 'jpeg', quality: 85 });
    await pg.setViewportSize({ width: 1080, height: 1440 });
  }
  await b.close();
})();
