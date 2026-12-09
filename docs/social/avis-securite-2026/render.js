const { chromium } = require('playwright');
const path = require('path');
const shots = [
  ['avis-1', 'cantia-avis-carrousel-1', 1], ['avis-2', 'cantia-avis-carrousel-2', 1],
  ['avis-3', 'cantia-avis-carrousel-3', 1], ['avis-4', 'cantia-avis-carrousel-4', 1],
  ['avis-5', 'cantia-avis-carrousel-5', 1],
  ['avis-story', 'cantia-avis-story-1080x1920', 1],
  ['avis-li', 'cantia-avis-linkedin-2400x1254', 2],
  ['secu-1', 'cantia-securite-carrousel-1', 1], ['secu-2', 'cantia-securite-carrousel-2', 1],
  ['secu-story', 'cantia-securite-story-1080x1920', 1],
  ['secu-li', 'cantia-securite-linkedin-2400x1254', 2],
];
(async () => {
  const browser = await chromium.launch();
  for (const dsf of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1920 }, deviceScaleFactor: dsf });
    await page.goto('file://' + path.join(__dirname, 'posts.html'));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    for (const [id, name, s] of shots) if (s === dsf)
      await page.locator('#' + id).screenshot({ path: path.join(__dirname, name + '.png') });
    await page.close();
  }
  await browser.close();
})();
