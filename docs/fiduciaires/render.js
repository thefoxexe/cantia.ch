// Renders guide-fiduciaire.html to PDF (A4) and PNG previews of each page.
// Usage: node render.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + path.join(__dirname, 'guide-fiduciaire.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => [...document.images].every((i) => i.complete));
  await p.pdf({ path: path.join(__dirname, 'cantia-accounting-guide-fiduciaire.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log('pdf ok');
  await b.close();
})();
