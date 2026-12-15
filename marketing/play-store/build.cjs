// Google Play store listing visuals, in the same plain style as the Instagram
// grid: a small label, one sentence, the real app large.
//   NODE_PATH=$(npm root -g) node marketing/play-store/build.cjs
// Output in marketing/play-store/out/:
//   icone-512.png, image-presentation-1024x500.png,
//   telephone-1..8.png (1080×1920, 9:16, also fine for 7" and 10" tablets),
//   tablette-7-1..8.png (1080×1920, 9:16, captures at a 7" tablet size),
//   tablette-10-1..8.png (1440×2560, 9:16, captures at a 10" tablet size),
//   ordinateur-1..4.png (1920×1080, 16:9).
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..', '..');
const OUT = path.join(__dirname, 'out');
const f = (p) => `file://${path.join(R, p)}`;
const P = (n) => f(`marketing/play-store/captures/fr-phone-${n}.jpg`);
const DK = (n) => f(`marketing/ecrans-app/fr-desk-${n}.jpg`);

const CREAM = { bg: '#f6f4ef', ink: '#1f1a17', muted: '#5c534c', mark: 'mark.png' };
const COPPER = { bg: '#a65d36', ink: '#ffffff', muted: '#f6e7da', mark: 'mark-white.png' };

const PHONES = [
  { t: CREAM, label: 'Accueil', text: 'Votre journée, vos chantiers et vos tâches dès l’ouverture.', img: P('home') },
  { t: COPPER, label: 'Devis', text: 'Un devis envoyé par e-mail ou par un lien, signé en ligne.', img: P('devis_d1') },
  { t: CREAM, label: 'Factures', text: 'Des factures avec QR suisse, en français, allemand ou italien.', img: P('devis_factures_f1') },
  { t: COPPER, label: 'Planning', text: 'Toute l’équipe sur un seul planning.', img: P('planning') },
  { t: CREAM, label: 'Chantiers', text: 'Tout le chantier sur une seule page.', img: P('chantiers_p1') },
  { t: COPPER, label: 'Sur le terrain', text: 'Notes, vocaux et rapports depuis le terrain.', img: P('chantiers_p1_feed') },
  { t: CREAM, label: 'Heures', text: 'Les heures saisies sur place, ou dictées.', img: P('rh') },
  { t: COPPER, label: 'Trésorerie', text: 'Votre trésorerie prévue sur 90 jours.', img: P('tresorerie') },
];

const TAB = (size, n) => f(`marketing/play-store/captures/fr-t${size}-${n}.jpg`);
const TABLETS = [
  { t: CREAM, label: 'Accueil', text: 'Votre journée, vos chantiers et vos tâches dès l’ouverture.', n: 'home' },
  { t: COPPER, label: 'Devis', text: 'Un devis envoyé par e-mail ou par un lien, signé en ligne.', n: 'devis_d1' },
  { t: CREAM, label: 'Factures', text: 'Des factures avec QR suisse, en français, allemand ou italien.', n: 'devis_factures_f1' },
  { t: COPPER, label: 'Planning', text: 'Toute l’équipe sur un seul planning.', n: 'planning' },
  { t: CREAM, label: 'Chantiers', text: 'Tout le chantier sur une seule page.', n: 'chantiers_p1' },
  { t: COPPER, label: 'Heures', text: 'Les heures saisies sur place, ou dictées.', n: 'rh' },
  { t: CREAM, label: 'Trésorerie', text: 'Votre trésorerie prévue sur 90 jours.', n: 'tresorerie' },
  { t: COPPER, label: 'Rentabilité', text: 'La marge réelle de chaque projet.', n: 'chantiers_p1_profitability' },
];

const DESKS = [
  { t: CREAM, label: 'Accueil', text: 'Toute l’entreprise sur un seul écran.', img: DK('home') },
  { t: COPPER, label: 'Devis', text: 'Le devis, prêt à envoyer et à signer en ligne.', img: DK('devis_d1') },
  { t: CREAM, label: 'Planning', text: 'Chaque personne, chaque jour.', img: DK('planning') },
  { t: COPPER, label: 'Rentabilité', text: 'La marge réelle de chaque projet.', img: DK('chantiers_p1_profitability') },
];

const FONTS = `
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin.woff2')})}
@font-face{font-family:DM;src:url(${f('public/fonts/dm-sans-latin-ext.woff2')});unicode-range:U+0100-024F}
*{box-sizing:border-box;margin:0}body{position:relative;overflow:hidden;font-family:DM,sans-serif}`;

const phonePage = (s) => `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
body{width:1080px;height:1920px;background:${s.t.bg};color:${s.t.ink}}
.label{position:absolute;left:90px;top:120px;font-size:40px;font-weight:500;color:${s.t.muted}}
.mk{position:absolute;right:90px;top:108px;height:64px}
.text{position:absolute;left:90px;top:190px;width:900px;font-size:84px;line-height:1.07;letter-spacing:-2.6px;font-weight:500}
.ph{position:absolute;left:50%;top:560px;transform:translateX(-50%);width:760px;padding:18px;background:#141210;border-radius:84px;box-shadow:0 30px 80px rgba(0,0,0,.25)}
.ph img{display:block;width:100%;border-radius:68px}
</style></head><body><div class="label">${s.label}</div><img class="mk" src="${f(`assets/brand/${s.t.mark}`)}">
<div class="text">${s.text}</div><div class="ph"><img src="${s.img}"></div></body></html>`;

// k scales the 1080-wide layout up to the canvas width.
const tabletPage = (s, size, W, H) => { const k = W / 1080; return `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
body{width:${W}px;height:${H}px;background:${s.t.bg};color:${s.t.ink}}
.label{position:absolute;left:${90 * k}px;top:${120 * k}px;font-size:${40 * k}px;font-weight:500;color:${s.t.muted}}
.mk{position:absolute;right:${90 * k}px;top:${108 * k}px;height:${64 * k}px}
.text{position:absolute;left:${90 * k}px;top:${190 * k}px;width:${900 * k}px;font-size:${78 * k}px;line-height:1.07;letter-spacing:${-2.4 * k}px;font-weight:500}
.tab{position:absolute;left:50%;top:${540 * k}px;transform:translateX(-50%);width:${860 * k}px;padding:${16 * k}px;background:#141210;border-radius:${46 * k}px;box-shadow:0 30px 80px rgba(0,0,0,.25)}
.tab img{display:block;width:100%;border-radius:${30 * k}px}
</style></head><body><div class="label">${s.label}</div><img class="mk" src="${f(`assets/brand/${s.t.mark}`)}">
<div class="text">${s.text}</div><div class="tab"><img src="${TAB(size, s.n)}"></div></body></html>`; };

const deskPage = (s) => `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
body{width:1920px;height:1080px;background:${s.t.bg};color:${s.t.ink}}
.label{position:absolute;left:110px;top:130px;font-size:36px;font-weight:500;color:${s.t.muted}}
.mk{position:absolute;left:110px;bottom:110px;height:64px}
.text{position:absolute;left:110px;top:190px;width:560px;font-size:76px;line-height:1.08;letter-spacing:-2.4px;font-weight:500}
.sc{position:absolute;left:760px;top:130px;width:1400px;height:985px;border-radius:22px 0 0 0;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.2);background:#fff}
.sc img{display:block;width:100%}
</style></head><body><div class="label">${s.label}</div><img class="mk" src="${f(`assets/brand/${s.t.mark}`)}">
<div class="text">${s.text}</div><div class="sc"><img src="${s.img}"></div></body></html>`;

const feature = `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
body{width:1024px;height:500px;background:${CREAM.bg};color:${CREAM.ink}}
.mk{position:absolute;left:64px;top:62px;height:56px}
.h{position:absolute;left:64px;top:160px;width:520px;font-size:58px;line-height:1.05;letter-spacing:-1.8px;font-weight:500}
.p{position:absolute;left:64px;top:310px;width:470px;font-size:23px;line-height:1.4;color:${CREAM.muted}}
.ph{position:absolute;left:640px;top:48px;width:320px;padding:9px;background:#141210;border-radius:40px;box-shadow:0 20px 50px rgba(0,0,0,.22)}
.ph img{display:block;width:100%;border-radius:32px}
.band{position:absolute;right:0;top:0;width:330px;height:500px;background:${COPPER.bg}}
</style></head><body><div class="band"></div><img class="mk" src="${f('assets/brand/logo.png')}">
<div class="h">La suite logique de vos projets.</div>
<div class="p">Devis, planning, heures, factures QR et salaires. Logiciel suisse, données hébergées à Zurich.</div>
<div class="ph"><img src="${P('home')}"></div></body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const shot = async (html, w, h, file) => {
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    const tmp = path.join(OUT, 'tmp.html');
    fs.writeFileSync(tmp, html);
    await pg.goto(`file://${tmp}`, { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready);
    await pg.screenshot({ path: path.join(OUT, file), type: 'png' });
    fs.unlinkSync(tmp);
    await pg.close();
  };
  for (let i = 0; i < PHONES.length; i++) await shot(phonePage(PHONES[i]), 1080, 1920, `telephone-${i + 1}.png`);
  for (let i = 0; i < TABLETS.length; i++) {
    await shot(tabletPage(TABLETS[i], 7, 1080, 1920), 1080, 1920, `tablette-7-${i + 1}.png`);
    await shot(tabletPage(TABLETS[i], 10, 1440, 2560), 1440, 2560, `tablette-10-${i + 1}.png`);
  }
  for (let i = 0; i < DESKS.length; i++) await shot(deskPage(DESKS[i]), 1920, 1080, `ordinateur-${i + 1}.png`);
  await shot(feature, 1024, 500, 'image-presentation-1024x500.png');
  await shot(`<body style="margin:0"><img src="${f('assets/icon.png')}" style="width:512px;height:512px;display:block">`, 512, 512, 'icone-512.png');
  await b.close();
})();
