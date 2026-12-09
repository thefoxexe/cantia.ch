const { chromium } = require('playwright');
const path = require('path');
const shots = [
  ['avis-feed', 'cantia-avis-post-1080x1350', 1],
  ['avis-story', 'cantia-avis-story-1080x1920', 1],
  ['avis-li', 'cantia-avis-linkedin-2400x1254', 2],
  ['secu-feed', 'cantia-securite-post-1080x1350', 1],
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
