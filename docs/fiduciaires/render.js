// Renders the fiduciary guide to PDF (A4) in French, German and Italian.
// Each PDF is also copied to public/, where accounting.cantia.ch offers the
// one in the language of the page (components/accounting/AccountingLanding.tsx).
// Usage: node render.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const GUIDES = [
  ['guide-fiduciaire.html', 'cantia-accounting-guide-fiduciaire.pdf'],
  ['guide-fiduciaire-de.html', 'cantia-accounting-leitfaden-treuhand.pdf'],
  ['guide-fiduciaire-it.html', 'cantia-accounting-guida-fiduciaria.pdf'],
];
(async () => {
  const b = await chromium.launch();
  for (const [html, pdf] of GUIDES) {
    const p = await b.newPage();
    await p.goto('file://' + path.join(__dirname, html));
    await p.evaluate(() => document.fonts.ready);
    await p.waitForFunction(() => [...document.images].every((i) => i.complete));
    await p.pdf({ path: path.join(__dirname, pdf), format: 'A4', printBackground: true, preferCSSPageSize: true });
    fs.copyFileSync(path.join(__dirname, pdf), path.join(__dirname, '../../public', pdf));
    console.log('pdf ok', pdf);
    await p.close();
  }
  await b.close();
})();
