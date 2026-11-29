// Renders lastday.html to MP4 (30 images/s): l-reel 1080 × 1920 (Reel, Story)
// and l-feed 1080 × 1350 (Instagram and LinkedIn feed), sound by sfx_lastday.py.
// Usage: node render_lastday.js [--preview]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const { execFileSync } = require('child_process');
(async () => {
  const preview = process.argv.includes('--preview');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = process.argv.find((a) => a.startsWith('--page='))?.slice(7) || 'lastday.html';
  await page.goto('file://' + path.join(__dirname, file));
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: 'body{background:#000} .film{margin:0}' });
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const durations = await page.evaluate(() => window.durations);
  const sfx = await page.evaluate(() => window.sfx);
  const useMusic = await page.evaluate(() => !!window.music);
  const pulse = await page.evaluate(() => window.pulse || [0.45, 9.0]);
  const names = { 'x-reel': 'cantia-black-friday-dernier-jour-9x16.mp4', 'x-feed': 'cantia-black-friday-dernier-jour-4x5.mp4', 'x-square': 'cantia-black-friday-dernier-jour-1x1.mp4', 'x-wide': 'cantia-black-friday-dernier-jour-16x9.mp4', 'l-reel': 'cantia-dernier-jour-9x16.mp4', 'l-feed': 'cantia-dernier-jour-4x5.mp4', 'l-square': 'cantia-dernier-jour-1x1.mp4', 'l-wide': 'cantia-dernier-jour-16x9.mp4' };
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7)?.split(',');
  for (const [id, dur] of Object.entries(durations)) {
    if (only && !only.includes(id)) continue;
    await page.evaluate((id) => document.querySelectorAll('.film').forEach((r) => (r.style.display = r.id === id ? 'block' : 'none')), id);
    const [w, h] = await page.evaluate((id) => [+document.getElementById(id).dataset.w, +document.getElementById(id).dataset.rh], id);
    await page.setViewportSize({ width: w, height: h });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ld-'));
    const times = preview ? (process.env.TIMES ? process.env.TIMES.split(',').map(Number) : [0.3, 0.8, 1.7, 3.0, 3.9, 5.5, 7.4, 8.7, 10.8]) : Array.from({ length: Math.round(dur * 30) }, (_, i) => i / 30);
    for (let i = 0; i < times.length; i++) {
      await page.evaluate(([id, t]) => window.frame(id, t), [id, times[i]]);
      await page.screenshot({ path: path.join(tmp, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 93 });
    }
    const outDir = path.join(__dirname, 'videos');
    if (preview) {
      for (const f of fs.readdirSync(tmp)) fs.copyFileSync(path.join(tmp, f), path.join(process.env.PREVIEW_DIR || outDir, `ld-${id}-${f}`));
    } else {
      const wav = path.join(tmp, 's.wav');
      if (useMusic) execFileSync('python3', [path.join(__dirname, 'music.py'), String(dur), wav]);
      else execFileSync('python3', [path.join(__dirname, 'sfx_lastday.py'), JSON.stringify(sfx), String(dur), wav, String(pulse[0]), String(pulse[1])]);
      const out = path.join(outDir, names[id]);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(tmp, '%04d.jpg'), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '19', '-preset', 'medium', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out]);
      console.log(out);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  await browser.close();
})();
