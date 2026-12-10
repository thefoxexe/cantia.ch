// Builds the product pictures of the public site (public/images/produit/):
// an app screen next to the document it produces, with the Cantia logo and a
// short caption. Their list, captions and alt texts live in
// lib/site/productImages.json (also read by the gallery on the features page
// and by scripts/generate-sitemap.mjs). Run by hand after changing the list or
// the screenshots:
//   NODE_PATH=$(npm root -g) node scripts/generate-product-images.cjs
// "pdf:<name>-<locale>" sources are rendered from public/exemples/ with pdftoppm.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const R = path.join(__dirname, '..');
const OUT = path.join(R, 'public/images/produit');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cantia-shots-'));
const LIST = JSON.parse(fs.readFileSync(path.join(R, 'lib/site/productImages.json'), 'utf8'));

function source(src) {
  if (!src.startsWith('pdf:')) return path.join(R, src);
  const name = src.slice(4);
  const [, doc, loc] = name.match(/^(.*)-(de|it)$/) ?? [null, name, ''];
  const pdf = path.join(R, `public/exemples/${doc}-cantia${loc ? `-${loc}` : ''}.pdf`);
  const out = path.join(TMP, name);
  execFileSync('pdftoppm', ['-r', '150', '-jpeg', '-singlefile', pdf, out]);
  return `${out}.jpg`;
}

const html = ({ app, side, kind, tag, caption }) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:DM;src:url(file://${R}/public/fonts/dm-sans-latin.woff2)}
@font-face{font-family:DM;src:url(file://${R}/public/fonts/dm-sans-latin-ext.woff2);unicode-range:U+0100-024F}
*{box-sizing:border-box;margin:0}
body{width:1600px;height:1000px;background:#f6f4ef;font-family:DM,sans-serif;position:relative;overflow:hidden}
.win{position:absolute;left:70px;top:90px;width:1060px;}
.win.solo{width:1460px;height:790px;}
.win{border-radius:14px;background:#fff;border:1px solid #dfe0d7;box-shadow:0 30px 70px rgba(37,41,33,.16);overflow:hidden}
.bar{height:22px;border-bottom:1px solid #ecece4}
.win>img{display:block;width:100%}
.doc,.wide{position:absolute;background:#fff;border-radius:6px;box-shadow:0 30px 70px rgba(37,41,33,.22);overflow:hidden;border:1px solid #e6e4dc}
.doc{right:80px;top:150px;width:470px}
.wide{right:60px;top:330px;width:760px}
.doc img,.wide img{display:block;width:100%}
.phone{position:absolute;right:150px;top:110px;width:360px;border-radius:44px;background:#1d201a;padding:12px;box-shadow:0 30px 70px rgba(37,41,33,.25)}
.phone img{display:block;width:100%;border-radius:34px}
.foot{position:absolute;left:70px;bottom:44px;display:flex;align-items:center;gap:16px}
.foot img{height:30px}
.tag{font-size:15px;font-weight:600;color:#a65d36;border:1px solid #e3cdbf;background:#fff;border-radius:999px;padding:6px 14px}
.cap{font-size:22px;color:#252921;font-weight:500}
</style></head><body>
<div class="win${kind === 'none' ? ' solo' : ''}"><div class="bar"></div><img src="file://${source(app)}"></div>
${kind === 'none' ? '' : kind === 'phone' ? `<div class="phone"><img src="file://${source(side)}"></div>` : `<div class="${kind}"><img src="file://${source(side)}"></div>`}
<div class="foot"><img src="file://${R}/assets/brand/logo.png"><span class="tag">${tag}</span><span class="cap">${caption}</span></div>
</body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  for (const items of Object.values(LIST)) {
    for (const it of items) {
      const file = path.join(TMP, `${it.file}.html`);
      fs.writeFileSync(file, html(it));
      await page.goto(`file://${file}`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(OUT, it.file), type: 'jpeg', quality: 82 });
      console.log(it.file);
    }
  }
  await browser.close();
})();
