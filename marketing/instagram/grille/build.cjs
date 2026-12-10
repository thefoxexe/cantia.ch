// Instagram profile grid, version 2: nine complete covers of 1080×1440 (3:4,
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

const CREAM = { bg: '#f6f4ef', ink: '#252921', accent: '#a65d36', muted: '#53574e', card: '#ffffff' };
const COPPER = { bg: '#a65d36', ink: '#ffffff', accent: '#f3dcc8', muted: '#f6e7da', card: '#ffffff' };
const INK = { bg: '#252921', ink: '#ffffff', accent: '#d9946c', muted: '#c9cbc0', card: '#ffffff' };

// visual: { type: 'doc' | 'screen' | 'phone', src, pos }
const POSTS = [
  { theme: CREAM, n: '01', plain: 'Le devis', accent: 'en quelques minutes.', visual: { type: 'doc', src: f('assets/marketing/site/devis-complet.jpg') } },
  { theme: COPPER, n: '02', plain: 'Le planning', accent: 'de toute l’équipe.', visual: { type: 'screen', src: E('desk-planning'), pos: '34% 10%' } },
  { theme: CREAM, n: '03', plain: 'La facture', accent: 'avec QR suisse.', visual: { type: 'doc', src: f('assets/marketing/site/facture-qr.jpg'), pos: 'bottom' } },
  { theme: COPPER, n: '04', plain: 'Le terrain', accent: 'dans la poche.', visual: { type: 'phone', src: E('phone-chantiers_p1_feed') } },
  { theme: INK, brand: true },
  { theme: COPPER, n: '06', plain: 'Les heures', accent: 'saisies sur place.', visual: { type: 'phone', src: E('phone-rh') } },
  { theme: CREAM, n: '07', plain: 'Les salaires', accent: 'aux taux suisses.', visual: { type: 'doc', src: f('public/showcase/fiche-salaire.webp') } },
  { theme: COPPER, n: '08', plain: 'La trésorerie', accent: 'sur 90 jours.', visual: { type: 'phone', src: E('phone-tresorerie') } },
  { theme: CREAM, n: '09', plain: 'La marge', accent: 'de chaque projet.', visual: { type: 'screen', src: E('desk-chantiers_p1_profitability'), pos: '30% 6%' } },
];

const css = (t) => `
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin.woff2')})}
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin-ext.woff2')});unicode-range:U+0100-024F}
@font-face{font-family:Serif;font-style:italic;src:url(${f('public/fonts/dm-serif-display-latin-italic.woff2')})}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1440px;position:relative;overflow:hidden;background:${t.bg};font-family:DM,sans-serif;color:${t.ink}}
.top{position:absolute;left:84px;right:84px;top:80px;display:flex;justify-content:space-between;align-items:center;font-size:30px;font-weight:500;color:${t.muted}}
.top img{height:38px}
.t1{position:absolute;left:84px;top:190px;font-size:118px;line-height:1;letter-spacing:-5px;font-weight:500}
.t2{position:absolute;left:88px;top:310px;font-family:Serif;font-style:italic;font-size:112px;line-height:1.05;color:${t.accent};letter-spacing:-2px}
.vis{position:absolute;left:84px;right:84px;top:520px;bottom:170px}
.doc{position:absolute;left:50%;top:0;width:600px;transform:translateX(-50%) rotate(-2deg);background:#fff;border-radius:8px;box-shadow:0 40px 90px rgba(0,0,0,.25);overflow:hidden;height:100%}
.doc img{display:block;width:100%;height:100%;object-fit:cover}
.screen{position:absolute;left:0;top:0;width:1040px;height:100%;border-radius:22px;overflow:hidden;background:#fff;box-shadow:0 40px 90px rgba(0,0,0,.22)}
.screen img{width:100%;height:100%;object-fit:cover;transform:scale(1.55);transform-origin:var(--pos)}
.phone{position:absolute;left:50%;top:0;transform:translateX(-50%);width:430px;padding:14px;background:#1d201a;border-radius:58px;box-shadow:0 40px 90px rgba(0,0,0,.3);height:calc(100% + 240px)}
.phone img{display:block;width:100%;border-radius:46px}
.foot{position:absolute;left:84px;right:84px;bottom:70px;display:flex;justify-content:space-between;align-items:center;font-size:32px;font-weight:500;color:${t.ink}}
.swipe{display:flex;align-items:center;gap:18px;padding:18px 30px;border-radius:999px;background:${t.bg === '#f6f4ef' ? '#252921' : '#ffffff'};color:${t.bg === '#f6f4ef' ? '#ffffff' : '#252921'}}
.swipe svg{width:34px;height:34px}
.dots{display:flex;gap:12px}.dots i{width:14px;height:14px;border-radius:50%;background:${t.ink};opacity:.3}.dots i:first-child{opacity:1}
`;

const arrow = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;

function page(p) {
  const t = p.theme;
  if (p.brand) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>${css(t)}
.mark{position:absolute;left:50%;top:330px;transform:translateX(-50%);width:300px}
.mark{top:220px!important;width:240px!important}
.w{position:absolute;left:0;right:0;top:560px;text-align:center;font-size:92px;letter-spacing:-4px;font-weight:500;line-height:1.05}
.wheel{position:absolute;left:0;right:0;top:770px;text-align:center;font-family:Serif;font-style:italic;font-size:84px;line-height:1.08;color:${t.accent}}
.wheel span{display:block}
.ch{position:absolute;left:0;right:0;top:1170px;display:flex;justify-content:center;align-items:center;gap:20px;font-size:34px;color:${t.muted}}
.flag{width:40px;height:40px;background:#d52b1e;border-radius:6px;position:relative}
.flag:before{content:'';position:absolute;left:16px;top:8px;width:8px;height:24px;background:#fff}
.flag:after{content:'';position:absolute;left:8px;top:16px;width:24px;height:8px;background:#fff}
</style></head><body>
<img class="mark" src="${f('assets/brand/mark.png')}">
<div class="w">La suite logique<br>de vos</div>
<div class="wheel"><span style="opacity:.28">projets.</span><span style="opacity:.55">chantiers.</span><span>mandats.</span><span style="opacity:.45">dossiers.</span></div>
<div class="ch"><span class="flag"></span>Logiciel suisse · cantia.ch</div>
<div class="foot"><span></span><span class="swipe">Découvrir ${arrow}</span></div>
</body></html>`;
  }
  const v = p.visual;
  const vis = v.type === 'doc' ? `<div class="doc"><img src="${v.src}" style="object-position:${v.pos ?? 'top'}"></div>`
    : v.type === 'phone' ? `<div class="phone"><img src="${v.src}"></div>`
    : `<div class="screen" style="--pos:${v.pos}"><img src="${v.src}"></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(t)}</style></head><body>
<div class="top"><img src="${f(t === CREAM ? 'assets/brand/logo.png' : 'assets/brand/logo-white.png')}"><span>${p.n}</span></div>
<div class="t1">${p.plain}</div><div class="t2">${p.accent}</div>
<div class="vis">${vis}</div>
<div class="foot"><span class="dots"><i></i><i></i><i></i><i></i><i></i></span><span class="swipe">Glissez ${arrow}</span></div>
</body></html>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1080, height: 1440 } });
  for (let i = 0; i < 9; i++) {
    const tmp = path.join(OUT, `p${i}.html`);
    fs.writeFileSync(tmp, page(POSTS[i]));
    await pg.goto(`file://${tmp}`, { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready);
    await pg.screenshot({ path: path.join(OUT, `post-${i + 1}.jpg`), type: 'jpeg', quality: 92 });
    fs.unlinkSync(tmp);
  }
  const tiles = [...Array(9)].map((_, i) => `<img src="file://${path.join(OUT, `post-${i + 1}.jpg`)}">`).join('');
  await pg.setContent(`<style>body{margin:0;background:#fff}div{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;width:1080px}img{width:100%;display:block}</style><div>${tiles}</div>`);
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: path.join(OUT, 'apercu-profil.jpg'), type: 'jpeg', quality: 90, fullPage: true });
  await b.close();
})();
