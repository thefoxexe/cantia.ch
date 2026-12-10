// Instagram profile grid, version 2: nine complete covers of 1080×1350 (4:5,
// the profile grid's ratio, nothing cropped). Each cover stands on its own —
// one feature, its title, the real product, and a « Glissez » cue — and
// together they draw a checkerboard in the brand colours (cream, copper, ink
// in the middle).
//   NODE_PATH=$(npm root -g) node marketing/instagram/grille/build.cjs
// Output: out/post-1.jpg … post-9.jpg (1 = top left) and apercu-profil.jpg.
// Publish post 9 first and post 1 last: the newest post lands top left.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const f = (p) => `file://${path.join(R, p)}`;
const E = (n) => f(`marketing/ecrans-app/fr-${n}.jpg`);

const CREAM = { bg: '#f6f4ef', ink: '#1f1a17', accent: '#a65d36', muted: '#5c534c', card: '#ffffff' };
const COPPER = { bg: '#a65d36', ink: '#ffffff', accent: '#f3dcc8', muted: '#f6e7da', card: '#ffffff' };
const INK = { bg: '#1f1a17', ink: '#ffffff', accent: '#d9946c', muted: '#cfc6bd', card: '#ffffff' };

// Version 3: plain and product-first. No numbers, dots, « Glissez » pill or
// two-tone serif titles: a small label, one plain sentence, and the real
// product large, running off the edge of the tile.
// visual: { type: 'doc' | 'screen' | 'phone', src, size, pos }
const POSTS = [
  { theme: CREAM, label: 'Devis', text: 'Un devis propre, signé en ligne par le client.', visual: { type: 'doc', src: f('assets/marketing/site/devis-complet.jpg'), size: '980px', pos: '0 0' } },
  { theme: COPPER, label: 'Planning', text: 'Toute l’équipe sur un seul&nbsp;planning.', visual: { type: 'screen', src: E('desk-planning'), size: '1700px', pos: '-40px -60px' } },
  { theme: CREAM, label: 'Factures', text: 'Des factures avec QR suisse, prêtes à payer.', visual: { type: 'doc', src: f('assets/marketing/site/facture-qr.jpg'), size: '1500px', pos: '-40px -1150px' } },
  { theme: COPPER, label: 'Sur le terrain', text: 'Notes et rapports depuis le&nbsp;terrain.', visual: { type: 'phone', src: E('phone-chantiers_p1_feed') } },
  { theme: INK, brand: true },
  { theme: COPPER, label: 'Heures', text: 'Les heures saisies sur&nbsp;place.', visual: { type: 'phone', src: E('phone-rh') } },
  { theme: CREAM, label: 'Salaires', text: 'Des fiches de salaire aux taux&nbsp;suisses.', visual: { type: 'doc', src: f('public/showcase/fiche-salaire.webp'), size: '980px', pos: '0 0' } },
  { theme: COPPER, label: 'Trésorerie', text: 'Votre trésorerie prévue sur 90&nbsp;jours.', visual: { type: 'phone', src: E('phone-tresorerie') } },
  { theme: CREAM, label: 'Rentabilité', text: 'La marge réelle de chaque&nbsp;projet.', visual: { type: 'screen', src: E('desk-chantiers_p1_profitability'), size: '1700px', pos: '-260px -80px' } },
];

const css = (t) => `
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin.woff2')})}
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin-ext.woff2')});unicode-range:U+0100-024F}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;position:relative;overflow:hidden;background:${t.bg};font-family:DM,sans-serif;color:${t.ink}}
.label{position:absolute;left:84px;top:96px;font-size:34px;font-weight:500;color:${t.muted}}
.mk{position:absolute;right:84px;top:88px;height:52px}
.text{position:absolute;left:84px;top:156px;width:860px;font-size:80px;line-height:1.06;letter-spacing:-2.5px;font-weight:500}
.doc{position:absolute;left:150px;right:150px;top:520px;bottom:-40px;background-color:#fff;background-repeat:no-repeat;border-radius:6px;box-shadow:0 24px 60px rgba(0,0,0,.14)}
.screen{position:absolute;left:84px;right:-120px;top:520px;bottom:-40px;background-color:#fff;background-repeat:no-repeat;border-radius:18px 0 0 0;box-shadow:0 24px 60px rgba(0,0,0,.16)}
.phone{position:absolute;left:300px;top:470px;width:480px;padding:14px;background:#141210;border-radius:62px;box-shadow:0 24px 60px rgba(0,0,0,.25)}
.phone img{display:block;width:100%;border-radius:50px}
`;

function page(p) {
  const t = p.theme;
  if (p.brand) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>${css(t)}
.big{position:absolute;left:50%;top:340px;transform:translateX(-50%);width:300px}
.w{position:absolute;left:0;right:0;top:740px;text-align:center;font-size:80px;letter-spacing:-2.5px;font-weight:500;line-height:1.06}
.u{position:absolute;left:0;right:0;bottom:110px;text-align:center;font-size:34px;color:${t.muted}}
</style></head><body>
<img class="big" src="${f('assets/brand/mark.png')}">
<div class="w">La suite logique<br>de vos projets.</div>
<div class="u">Logiciel suisse · cantia.ch</div>
</body></html>`;
  }
  const v = p.visual;
  const vis = v.type === 'phone' ? `<div class="phone"><img src="${v.src}"></div>`
    : `<div class="${v.type}" style="background-image:url('${v.src}');background-size:${v.size} auto;background-position:${v.pos}"></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(t)}</style></head><body>
<div class="label">${p.label}</div><img class="mk" src="${f(t === CREAM ? 'assets/brand/mark.png' : 'assets/brand/mark-white.png')}">
<div class="text">${p.text}</div>
${vis}
</body></html>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  for (let i = 0; i < 9; i++) {
    const tmp = path.join(OUT, `p${i}.html`);
    fs.writeFileSync(tmp, page(POSTS[i]));
    await pg.goto(`file://${tmp}`, { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready);
    await pg.screenshot({ path: path.join(OUT, `post-${i + 1}.jpg`), type: 'jpeg', quality: 92 });
    fs.unlinkSync(tmp);
  }
  const tiles = [...Array(9)].map((_, i) => `<img src="file://${path.join(OUT, `post-${i + 1}.jpg`)}">`).join('');
  await pg.setContent(`<style>body{margin:0;background:#fff}div{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;width:1080px}img{width:100%;aspect-ratio:3/4;object-fit:cover;display:block}</style><div>${tiles}</div>`);
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: path.join(OUT, 'apercu-profil.jpg'), type: 'jpeg', quality: 90, fullPage: true });
  await b.close();
})();
