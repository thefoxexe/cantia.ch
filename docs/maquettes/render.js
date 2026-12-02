// Renders the proposal mockups to PNG. Usage: node render.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  for (const name of ['couleurs', 'onboarding']) {
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
    await p.goto('file://' + path.join(__dirname, name + '.html'));
    await p.evaluate(() => document.fonts.ready);
    await p.locator('.sheet').screenshot({ path: path.join(__dirname, name + '.png') });
    await p.close();
  }
  await b.close();
})();
