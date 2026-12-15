import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { robotsTxt } from './ai-robots.mjs';

// Static export of partners.cantia.ch: Expo Router rooted at app-partners/
// (PARTNERS_BUILD=1, see app.config.js), written to dist/ like the main
// site, so the same netlify.toml publish directory works for both sites.
const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(rootDir, process.env.PARTNERS_OUTPUT_DIR ?? 'dist');

if (existsSync(outputDir)) rmSync(outputDir, { recursive: true, force: true });

execFileSync('node', ['scripts/patch-rnw-font.mjs'], { cwd: rootDir, stdio: 'inherit' });
console.log(`Building partners.cantia.ch (app-partners/ -> ${path.relative(rootDir, outputDir)}/)...`);
execFileSync('npx', ['expo', 'export', '-p', 'web', '-c', '--output-dir', path.relative(rootDir, outputDir)], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, PARTNERS_BUILD: '1' },
});

// public/ is shared with the main site: drop what only cantia.ch uses
// (demo videos, PDFs, Netlify form stubs, the app's service worker...).
for (const entry of [
  'aide', 'help-shots', 'downloads', 'showcase', 'videos', '_sitemap.html', 'contact-form.html', 'sur-mesure-form.html', 'llms.txt', 'sw.js',
  'manifest.json', 'cantia-demo.mp4', 'cantia-demo.webm', 'cantia-demo-de.mp4', 'cantia-demo-de.webm',
  'cantia-dossier-b2b-fr.pdf', 'cantia-dossier-b2b-de.pdf', 'cantia-dossier-presentation-fr.pdf', 'cantia-dossier-presentation-de.pdf', 'cantia-dossier-presentation-it.pdf',
]) {
  rmSync(path.join(outputDir, entry), { recursive: true, force: true });
}

// Netlify applies _redirects before netlify.toml, so these rules win over
// the main site's ones (which don't apply to this site's files anyway).
// Every route has its own prerendered HTML; anything else goes home.
const partnerPages = ['partenaires/webalp', 'de/partenaires/webalp', 'it/partenaires/webalp'];
const routes = ['connexion', 'espace', 'de', 'it', ...partnerPages];
const redirects = [
  ...routes.map((r) => `/${r}  /${r}.html  200`),
  '/*  /  302',
  '',
].join('\n');
writeFileSync(path.join(outputDir, '_redirects'), redirects);
// What AI assistants read first about this site (llmstxt.org).
copyFileSync(path.join(rootDir, 'scripts', 'llms', 'partners.txt'), path.join(outputDir, 'llms.txt'));
writeFileSync(path.join(outputDir, 'robots.txt'), robotsTxt({ disallow: ['/connexion', '/espace'], sitemap: 'https://partners.cantia.ch/sitemap.xml' }));
const today = new Date().toISOString().slice(0, 10);
writeFileSync(
  path.join(outputDir, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', 'de', 'it', ...partnerPages].map((p) => `  <url><loc>https://partners.cantia.ch/${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
${['cantia-partners-guide-partenaire.pdf', 'cantia-partners-leitfaden-partner.pdf', 'cantia-partners-guida-partner.pdf'].map((f) => `  <url><loc>https://partners.cantia.ch/${f}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`,
);
console.log('partners.cantia.ch build ready.');
