// Carrousels Instagram / Facebook (1080×1350) et PDF LinkedIn : avis clients et sécurité.
// Identité du site (DM Sans, DM Serif Display italique, papier / vert sombre / cuivre).
// Captures réelles de l'app (mode démo, iPhone 393×852 pt) dans captures/.
// node docs/social/avis-securite-2026/build.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../../..');
const f = (p) => 'file://' + path.join(ROOT, p);
const cap = (n) => 'file://' + path.join(HERE, 'captures', n + '.jpg');

const css = `
@font-face { font-family: 'DM Sans'; src: url('${f('public/fonts/dm-sans-latin.woff2')}') format('woff2'); font-weight: 100 1000; }
@font-face { font-family: 'DM Sans'; src: url('${f('public/fonts/dm-sans-latin-ext.woff2')}') format('woff2'); font-weight: 100 1000; unicode-range: U+0100-024F, U+2000-20FF; }
@font-face { font-family: 'DM Serif'; font-style: italic; src: url('${f('public/fonts/dm-serif-display-latin-italic.woff2')}') format('woff2'); }
@font-face { font-family: 'DM Serif'; font-style: italic; src: url('${f('public/fonts/dm-serif-display-latin-ext-italic.woff2')}') format('woff2'); unicode-range: U+0100-024F, U+2000-20FF; }
* { margin: 0; padding: 0; box-sizing: border-box; }
body { width: 1080px; height: 1350px; overflow: hidden; position: relative; font-family: 'DM Sans', sans-serif; -webkit-font-smoothing: antialiased; }
.paper { background: #f6f4ef; color: #252921; --accent: #a65d36; --muted: #53574e; --line: #dfe0d7; }
.dark { background: #252921; color: #f4f3e9; --accent: #d9aa85; --muted: #b2b9a7; --line: rgba(255,255,255,.14); }
.top { position: absolute; left: 80px; right: 80px; top: 72px; display: flex; justify-content: space-between; align-items: center; }
.top img { height: 36px; }
.top .n { font-size: 22px; color: var(--muted); font-weight: 500; letter-spacing: 1px; }
.eyebrow { font-size: 22px; letter-spacing: 4px; text-transform: uppercase; color: var(--accent); font-weight: 600; }
h1 { font-weight: 500; letter-spacing: -4px; line-height: 1.02; }
h1 em, .q em { font-family: 'DM Serif', serif; font-style: italic; font-weight: 400; color: var(--accent); letter-spacing: -1px; }
.lead { color: var(--muted); line-height: 1.45; font-size: 30px; }
.pill { display: inline-flex; align-items: center; gap: 14px; background: #a65d36; color: #fff; border-radius: 12px; font-weight: 600; font-size: 28px; padding: 20px 30px; }
.swipe { position: absolute; right: 80px; bottom: 72px; font-size: 22px; color: var(--muted); font-weight: 500; display: flex; gap: 12px; align-items: center; }
.stars { display: flex; gap: 6px; }
.stars svg { width: 30px; height: 30px; fill: #c9792c; }

/* Téléphone aux proportions réelles : écran 393×852 pt, coins 55 pt, Dynamic Island 126×37 pt. */
.phone { position: absolute; left: 50%; transform: translateX(-50%); width: calc(var(--pw) + 24px); padding: 12px; border-radius: calc(var(--pw) * 55 / 393 + 12px); background: #121311; box-shadow: 0 0 0 2px #3b3d38, 0 50px 110px rgba(0,0,0,.35); }
.paper .phone { box-shadow: 0 0 0 2px #2c2e2a, 0 50px 110px rgba(37,41,33,.28); }
.screen { position: relative; width: var(--pw); height: calc(var(--pw) * 852 / 393); border-radius: calc(var(--pw) * 55 / 393); overflow: hidden; background: #f6f4ef; }
.status { height: calc(var(--pw) * 54 / 393); display: flex; align-items: center; justify-content: space-between; padding: 0 calc(var(--pw) * 34 / 393) 0 calc(var(--pw) * 50 / 393); color: #111; font-weight: 600; font-size: calc(var(--pw) * 17 / 393); }
.status svg { height: calc(var(--pw) * 12 / 393); }
.island { position: absolute; top: calc(var(--pw) * 11 / 393); left: 50%; transform: translateX(-50%); width: calc(var(--pw) * 126 / 393); height: calc(var(--pw) * 37 / 393); border-radius: 999px; background: #000; }
.screen img { width: 100%; display: block; }
`;

const star = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>';
const stars = `<div class="stars">${star.repeat(5)}</div>`;
const icons = `<span style="display:flex;gap:6px;align-items:center">
<svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
<svg viewBox="0 0 16 12"><path d="M8 2.2c2.4 0 4.6.9 6.2 2.5l1.2-1.2A10.4 10.4 0 0 0 8 .5 10.4 10.4 0 0 0 .6 3.5l1.2 1.2A8.7 8.7 0 0 1 8 2.2zm0 3.4c1.5 0 2.8.6 3.8 1.5l1.2-1.2A7 7 0 0 0 8 3.9a7 7 0 0 0-5 2l1.2 1.2c1-.9 2.3-1.5 3.8-1.5zM8 9l-2 2 2 1 2-1-2-2z"/></svg>
<svg viewBox="0 0 27 12" style="height:calc(var(--pw)*13/393)"><rect x=".5" y=".5" width="23" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="25" y="4" width="1.6" height="4" rx=".8" opacity=".4"/></svg></span>`;
const phone = (shot, pw, top) => `<div class="phone" style="--pw:${pw}px;top:${top}px"><div class="screen"><div class="island"></div><div class="status"><span>9:41</span>${icons}</div><img src="${cap(shot)}"></div></div>`;
const top = (dark, i, n) => `<div class="top"><img src="${f(dark ? 'assets/brand/logo-white.png' : 'assets/brand/logo.png')}"><span class="n">${i} / ${n}</span></div>`;

// ---------- Avis ----------
// Avis réels (table site_reviews, tous à 5/5), repris mot pour mot ; certains sont raccourcis.
const reviews = [
  { q: "Je suis à mon compte et l’application simplifie énormément de choses. Ça me fait <em>gagner du temps.</em>", n: 'Romain Rochat', i: 'RR' },
  { q: "Le service client est au top et l’équipe <em>écoute nos besoins</em> pour faire évoluer le logiciel.", n: 'Thomas B.', i: 'TB' },
  { q: "Logiciel très complet ! <em>Tout au même endroit</em> pour pas me perdre, c’est ce qu’il me fallait.", n: 'Anthony', i: 'A' },
  { q: "Application très intuitive et <em>simple d’utilisation.</em> Je recommande.", n: 'Flo', i: 'F' },
  { q: "Cantia.ch est un accompagnant <em>fiable et efficace !</em>", n: 'Prabakar Arul', i: 'PA' },
];
const AN = reviews.length + 2;
const avis = [];
avis.push(`<body class="paper">${top(false, 1, AN)}
<div style="position:absolute;left:80px;right:80px;top:250px">
  <div class="eyebrow">Avis clients</div>
  <h1 style="font-size:150px;margin-top:34px">Nos clients<br>nous disent <em>ça.</em></h1>
</div>
<div style="position:absolute;left:80px;top:760px;width:600px;transform:rotate(-2.5deg);background:#fffefa;border:1px solid #dfe0d7;border-radius:12px;padding:30px 34px;box-shadow:0 24px 60px rgba(37,41,33,.10)">${stars}<p style="font-size:27px;line-height:1.35;margin-top:16px;letter-spacing:-.3px">« Ça me fait gagner du temps. »</p><div style="font-size:21px;color:#53574e;margin-top:14px">Romain Rochat</div></div>
<div style="position:absolute;left:400px;top:900px;width:600px;transform:rotate(2deg);background:#fffefa;border:1px solid #dfe0d7;border-radius:12px;padding:30px 34px;box-shadow:0 24px 60px rgba(37,41,33,.10)">${stars}<p style="font-size:27px;line-height:1.35;margin-top:16px;letter-spacing:-.3px">« Le service client est au top et l’équipe écoute nos besoins. »</p><div style="font-size:21px;color:#53574e;margin-top:14px">Thomas B.</div></div>
<div style="position:absolute;left:140px;top:1090px;width:600px;transform:rotate(-1deg);background:#fffefa;border:1px solid #dfe0d7;border-radius:12px;padding:30px 34px;box-shadow:0 24px 60px rgba(37,41,33,.10)">${stars}<p style="font-size:27px;line-height:1.35;margin-top:16px;letter-spacing:-.3px">« Tout au même endroit pour pas me perdre. »</p><div style="font-size:21px;color:#53574e;margin-top:14px">Anthony</div></div>
<div class="swipe" style="display:none">Glissez <span style="font-size:28px">→</span></div></body>`);
reviews.forEach((r, k) => avis.push(`<body class="paper">${top(false, k + 2, AN)}
<div style="position:absolute;left:80px;right:80px;top:250px">
  <div style="font-family:'DM Serif',serif;font-style:italic;font-size:260px;line-height:.6;color:#a65d36;height:120px">“</div>
  <p class="q" style="font-size:${r.q.length > 110 ? 64 : 76}px;font-weight:500;letter-spacing:-2.5px;line-height:1.12;margin-top:40px">${r.q}</p>
</div>
<div style="position:absolute;left:80px;right:80px;bottom:80px;border-top:1px solid var(--line);padding-top:44px;display:flex;align-items:center;gap:26px">
  <div style="width:84px;height:84px;border-radius:50%;background:#e9d7c5;color:#8d4b2b;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:600">${r.i}</div>
  <div style="flex:1"><div style="font-size:32px;font-weight:600;letter-spacing:-.5px">${r.n}</div><div style="font-size:23px;color:var(--muted);margin-top:4px">Client Cantia · avis laissé dans l’application</div></div>
  ${stars}
</div></body>`));
avis.push(`<body class="paper">${top(false, AN, AN)}
<div style="position:absolute;left:80px;right:80px;top:250px">
  <div class="eyebrow">À votre tour</div>
  <h1 style="font-size:128px;margin-top:34px">Essayez Cantia,<br><em>14 jours offerts.</em></h1>
  <p class="lead" style="margin-top:40px;max-width:860px">Devis, factures QR, chantiers, heures et salaires dans un seul logiciel suisse. Sans engagement.</p>
</div>
<div style="position:absolute;left:80px;right:80px;bottom:80px;border-top:1px solid var(--line);padding-top:48px;display:flex;justify-content:space-between;align-items:center">
  <div style="font-size:26px;color:var(--muted)"><b style="color:#252921;font-weight:600">Conçu et hébergé en Suisse</b></div>
  <div class="pill">cantia.ch</div>
</div></body>`);

// ---------- Sécurité ----------
const SN = 6;
const head = (i, eyebrow, title, lead) => `${top(false, i, SN)}
<div style="position:absolute;left:80px;right:80px;top:190px">
  <div class="eyebrow">${eyebrow}</div>
  <h1 style="font-size:84px;letter-spacing:-3px;margin-top:24px">${title}</h1>
  <p class="lead" style="font-size:28px;margin-top:24px;max-width:900px">${lead}</p>
</div>`;
const secu = [
  `<body class="paper">${top(false, 1, SN)}
<div style="position:absolute;left:80px;right:80px;top:190px">
  <div class="eyebrow">Sécurité</div>
  <h1 style="font-size:132px;margin-top:28px">Cantia,<br><em>encore plus sûr.</em></h1>
  <p class="lead" style="margin-top:26px">Un QR code à scanner, et votre téléphone devient votre clé.</p>
</div>
${phone('qr', 560, 560)}
</body>`,
  `<body class="paper">${head(2, 'Connexion', 'Une application<br><em>d’authentification.</em>', 'Après le mot de passe, un code à 6 chiffres créé par votre téléphone. Sans lui, personne n’entre.')}
${phone('totp', 470, 650)}</body>`,
  `<body class="paper">${head(3, 'Actions sensibles', 'Un code avant<br><em>chaque action sensible.</em>', 'IBAN, paiements, salaires, fiduciaire : Cantia vérifie que c’est bien vous, et prévient les administrateurs.')}
${phone('actions', 470, 650)}</body>`,
  `<body class="paper">${head(4, 'Rôles', 'Chacun voit<br><em>ce qu’il doit voir.</em>', 'Aucun, Voir ou Gérer, module par module. La règle est appliquée par la base de données, pas seulement à l’écran.')}
${phone('role-membre', 470, 650)}</body>`,
  `<body class="paper">${head(5, 'Modules', 'Les modules sensibles,<br><em>sous clé.</em>', 'Salaires, trésorerie : protégez-les par un code. Une fois saisi, le module reste ouvert 30 minutes.')}
${phone('modules', 470, 650)}</body>`,
  `<body class="paper">${top(false, 6, SN)}
<div style="position:absolute;left:80px;right:80px;top:250px">
  <div class="eyebrow">Trois niveaux</div>
  <h1 style="font-size:120px;margin-top:30px">Choisissez<br><em>votre niveau.</em></h1>
</div>
<div style="position:absolute;left:80px;right:80px;top:700px;border-top:1px solid var(--line)">
  ${[['1', 'Mot de passe', 'Pour entrer dans Cantia.'], ['2', 'Code par e-mail', 'Avant les actions sensibles, avec une alerte aux administrateurs.'], ['3', 'Application d’authentification', 'Le code de votre téléphone à chaque connexion.']].map(([n, t, d]) => `
  <div style="display:flex;gap:36px;padding:30px 0;border-bottom:1px solid var(--line);align-items:baseline">
    <div style="font-family:'DM Serif',serif;font-style:italic;font-size:64px;color:#a65d36;width:60px;line-height:1">${n}</div>
    <div><div style="font-size:38px;font-weight:500;letter-spacing:-1px">${t}</div><div style="font-size:25px;color:var(--muted);margin-top:6px">${d}</div></div>
  </div>`).join('')}
</div>
<div style="position:absolute;left:80px;right:80px;bottom:80px;display:flex;justify-content:space-between;align-items:center">
  <div style="font-size:25px;color:var(--muted)">Dans Cantia : <b style="color:#252921;font-weight:600">Réglages › Sécurité</b></div>
  <div class="pill">cantia.ch</div>
</div></body>`,
];

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
const out = [];
for (const [name, slides] of [['avis', avis], ['securite', secu]]) {
  const files = [];
  for (let i = 0; i < slides.length; i++) {
    const tmp = path.join(HERE, '_tmp.html');
    fs.writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>${css}</style>${slides[i]}`);
    await p.goto('file://' + tmp);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    const file = path.join(HERE, `cantia-${name}-${String(i + 1).padStart(2, '0')}.png`);
    await p.screenshot({ path: file });
    files.push(file);
    fs.unlinkSync(tmp);
  }
  // PDF LinkedIn (carrousel « document ») : une page par image.
  const html = `<!doctype html><style>@page{size:1080px 1350px;margin:0}body{margin:0}img{display:block;width:1080px;height:1350px;page-break-after:always}</style>` + files.map((x) => `<img src="file://${x}">`).join('');
  const tmp = path.join(HERE, '_pdf.html');
  fs.writeFileSync(tmp, html);
  await p.goto('file://' + tmp);
  await p.pdf({ path: path.join(HERE, `cantia-${name}-linkedin.pdf`), width: '1080px', height: '1350px', printBackground: true });
  fs.unlinkSync(tmp);
  out.push(name + ': ' + files.length);
}
await b.close();
console.log(out.join(', '));
