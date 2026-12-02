// Renders merci.html (thank-you story and post after Black Friday 2026) to PNG.
// Usage: node render_merci.js
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 1200 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'merci.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => [...document.images].every((i) => i.complete));
  for (const el of await p.$$('[data-out]')) {
    const out = await el.getAttribute('data-out');
    await el.screenshot({ path: path.join(__dirname, out) });
    console.log(out);
  }
  await b.close();
})();
