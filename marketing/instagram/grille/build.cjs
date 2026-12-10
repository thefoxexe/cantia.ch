// Instagram profile grid: one 3240×4320 picture cut into 9 posts of
// 1080×1440 (3:4, the ratio of the profile grid, so nothing is cropped).
//   NODE_PATH=$(npm root -g) node marketing/instagram/grille/build.cjs
// Output: marketing/instagram/grille/out/post-1.jpg … post-9.jpg (1 = top
// left, read like a page) and apercu-profil.jpg. Publish post 9 first and
// post 1 last: the newest post lands top left.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const f = (p) => `file://${path.join(R, p)}`;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin.woff2')})}
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin-ext.woff2')});unicode-range:U+0100-024F}
@font-face{font-family:Serif;font-style:italic;src:url(${f('public/fonts/dm-serif-display-latin-italic.woff2')})}
*{box-sizing:border-box;margin:0}
body{width:3240px;height:4320px;position:relative;overflow:hidden;background:#f6f4ef;font-family:DM,sans-serif;color:#252921}
/* row 1: the site's headline, two tones */
.logo{position:absolute;left:150px;top:150px;height:92px}
.h1{position:absolute;left:150px;top:470px;font-size:390px;line-height:.98;letter-spacing:-22px;font-weight:500}
.h2{position:absolute;left:160px;top:860px;font-family:Serif;font-style:italic;font-size:430px;line-height:1;color:#a65d36;letter-spacing:-6px}
.swiss{position:absolute;right:150px;top:165px;display:flex;align-items:center;gap:26px;font-size:54px;font-weight:500}
.flag{width:64px;height:64px;background:#d52b1e;border-radius:8px;position:relative}
.flag:before{content:'';position:absolute;left:26px;top:13px;width:12px;height:38px;background:#fff}
.flag:after{content:'';position:absolute;left:13px;top:26px;width:38px;height:12px;background:#fff}
/* row 2: the real app */
.lid{position:absolute;left:330px;top:1500px;width:2080px;padding:56px;background:#1d201a;border-radius:54px;box-shadow:0 80px 160px rgba(37,41,33,.25)}
.lid img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top left;border-radius:10px}
.base{position:absolute;left:230px;top:2840px;width:2280px;height:40px;background:#cfcabd;border-radius:0 0 60px 60px}
.phone{position:absolute;left:2300px;top:1640px;width:600px;padding:22px;background:#1d201a;border-radius:84px;box-shadow:0 80px 160px rgba(37,41,33,.3)}
.phone img{display:block;width:100%;border-radius:64px}
/* row 3: the documents, one per post, on copper */
.band{position:absolute;left:0;top:2880px;width:3240px;height:1440px;background:#a65d36}
.doc{position:absolute;top:3150px;width:640px;background:#fff;border-radius:10px;box-shadow:0 50px 100px rgba(0,0,0,.28)}
.doc img{display:block;width:100%;border-radius:10px}
.lab{position:absolute;top:4110px;width:1080px;text-align:center;color:#fff;font-size:64px;font-weight:500;letter-spacing:-1px}
</style></head><body>
<img class="logo" src="${f('assets/brand/logo.png')}">
<div class="swiss"><span class="flag"></span>Logiciel suisse</div>
<div class="h1">La suite logique</div>
<div class="h2">de vos chantiers.</div>
<div class="lid"><img src="${f('marketing/ecrans-app/fr-desk-planning.jpg')}"></div>
<div class="base"></div>
<div class="phone"><img src="${f('marketing/ecrans-app/fr-phone-home.jpg')}"></div>
<div class="band"></div>
<div class="doc" style="left:220px;transform:rotate(-3deg)"><img src="${f('assets/marketing/site/devis-complet.jpg')}"></div>
<div class="doc" style="left:1300px;transform:rotate(1.5deg)"><img src="${f('assets/marketing/site/facture-qr.jpg')}"></div>
<div class="doc" style="left:2380px;transform:rotate(-1deg)"><img src="${f('public/showcase/fiche-salaire.webp')}"></div>
<div class="lab" style="left:0">Devis</div>
<div class="lab" style="left:1080px">Facture QR</div>
<div class="lab" style="left:2160px">Salaires</div>
</body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = path.join(OUT, 'grille.html');
  fs.writeFileSync(tmp, html);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 3240, height: 4320 } });
  await p.goto(`file://${tmp}`, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  const full = path.join(OUT, 'grille-complete.png');
  await p.screenshot({ path: full });
  for (let i = 0; i < 9; i++) {
    const x = (i % 3) * 1080, y = Math.floor(i / 3) * 1440;
    await p.screenshot({ path: path.join(OUT, `post-${i + 1}.jpg`), type: 'jpeg', quality: 92, clip: { x, y, width: 1080, height: 1440 } });
  }
  // what the profile shows: 3 columns with Instagram's thin gaps
  const tiles = [...Array(9)].map((_, i) => `<img src="file://${path.join(OUT, `post-${i + 1}.jpg`)}">`).join('');
  await p.setViewportSize({ width: 1080, height: 1440 });
  await p.setContent(`<style>body{margin:0;background:#fff}div{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;width:1080px}img{width:100%;display:block}</style><div>${tiles}</div>`);
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(OUT, 'apercu-profil.jpg'), type: 'jpeg', quality: 90, fullPage: true });
  fs.unlinkSync(tmp);
  await b.close();
})();
