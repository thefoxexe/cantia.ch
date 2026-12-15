// Netlify "ignore" step (netlify.toml, [build] ignore): decides, before
// anything is installed, whether this Netlify site has to be rebuilt for
// the commits pushed since its last build. Exit 0 cancels the build (no
// deploy), exit 1 builds. One repository feeds four sites (CANTIA_SURFACE):
//   main        cantia.ch + app.cantia.ch (Expo Router root app/)
//   demo        demo.cantia.ch (root app/, compiled as the demo)
//   partners    partners.cantia.ch (root app-partners/)
//   accounting  accounting.cantia.ch (root app-accounting/)
// Each site follows the imports from its own route root: a change in lib/
// or components/ rebuilds partners only if partners actually uses that file.
// The main site also reads lib/ files from its build scripts (SEO, help,
// blog), so it rebuilds for any change in app/, lib/, components/ or assets/.
// When in doubt it builds: unknown files, no previous build, git error.
// CANTIA_FORCE_BUILD=1 in the site's environment always builds.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const surface = process.env.CANTIA_SURFACE || 'main';

const BUILD = 1;
const SKIP = 0;

function done(code, reason) {
  console.log(`[netlify-ignore] ${surface}: ${code === SKIP ? 'build skipped' : 'build'} (${reason})`);
  process.exit(code);
}

// Never deployed: database, docs, notes for the agents.
const IGNORED = [/^supabase\//, /^docs\//, /^\.claude\//, /^[^/]+\.md$/, /^LICENSE$/, /^eas\.json$/, /^\.mcp\.json$/, /\.test\.mjs$/];
// Shared by every build: dependencies, Expo and Netlify config, public files.
const GLOBAL = [
  /^package(-lock)?\.json$/, /^\.npmrc$/, /^netlify\.toml$/, /^netlify\//, /^app\.config\.js$/, /^app\.json$/,
  /^babel\.config\.js$/, /^tsconfig\.json$/, /^index\.ts$/, /^public\//, /^scripts\/netlify-ignore\.mjs$/,
];
// Folders whose files count only when a site imports them.
const TRACKED = ['app/', 'app-marketing/', 'app-partners/', 'app-accounting/', 'lib/', 'components/', 'assets/', 'marketing/', 'fixtures/', 'scripts/'];

const SITES = {
  main: { routeRoot: 'app', scripts: null },
  demo: { routeRoot: 'app', scripts: ['scripts/build-demo.mjs'] },
  partners: { routeRoot: 'app-partners', scripts: ['scripts/build-partners.mjs'] },
  accounting: { routeRoot: 'app-accounting', scripts: ['scripts/build-accounting.mjs'] },
};

const EXTENSIONS = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json', '.web.tsx', '.web.ts', '.web.js', '.native.tsx', '.native.ts', '.ios.tsx', '.android.tsx'];
const CODE = /\.(tsx?|jsx?|mjs)$/;
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;

function walk(dir, out = []) {
  for (const name of readdirSync(path.join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(path.join(root, rel)).isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

function resolve(fromFile, spec) {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  const found = [];
  for (const ext of EXTENSIONS) {
    for (const candidate of [base + ext, `${base}/index${ext}`]) {
      if (candidate.endsWith('/index') || !existsSync(path.join(root, candidate))) continue;
      if (statSync(path.join(root, candidate)).isFile()) found.push(candidate);
    }
  }
  // Image densities picked by the bundler (logo.png -> logo@2x.png).
  const img = base.match(/^(.*)\.(png|jpe?g|webp|gif)$/);
  if (img) for (const d of ['@2x', '@3x']) if (existsSync(path.join(root, `${img[1]}${d}.${img[2]}`))) found.push(`${img[1]}${d}.${img[2]}`);
  return found;
}

// Every file reachable from the entries through relative imports.
function graph(entries) {
  const seen = new Set();
  const stack = [...entries];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!CODE.test(file)) continue;
    const src = readFileSync(path.join(root, file), 'utf8');
    for (const m of src.matchAll(SPECIFIER)) {
      if (!m[1].startsWith('.')) continue;
      for (const dep of resolve(file, m[1])) if (!seen.has(dep)) stack.push(dep);
    }
  }
  return seen;
}

try {
  if (process.env.CANTIA_FORCE_BUILD === '1') done(BUILD, 'CANTIA_FORCE_BUILD');
  if (process.env.INCOMING_HOOK_URL || process.env.INCOMING_HOOK_TITLE) done(BUILD, 'build hook');
  const site = SITES[surface];
  if (!site) done(BUILD, `unknown surface ${surface}`);

  const from = process.env.CACHED_COMMIT_REF;
  const to = process.env.COMMIT_REF;
  if (!from || !to || from === to) done(BUILD, 'no previous build to compare with');

  const changed = execFileSync('git', ['diff', '--name-only', from, to], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
  if (!changed.length) done(SKIP, 'no file changed');

  const relevant = changed.filter((f) => !IGNORED.some((r) => r.test(f)));
  if (!relevant.length) done(SKIP, `only database or docs changed (${changed.length} files)`);

  const global = relevant.find((f) => GLOBAL.some((r) => r.test(f)));
  if (global) done(BUILD, `shared file changed: ${global}`);
  const unknown = relevant.find((f) => !TRACKED.some((d) => f.startsWith(d)));
  if (unknown) done(BUILD, `file outside the tracked folders: ${unknown}`);

  if (surface === 'main') {
    // Build scripts read lib/ and the rest directly: any change outside the
    // other sites' own folders rebuilds the main site.
    const own = relevant.find((f) => !/^(app-partners|app-accounting|app-marketing|marketing|fixtures)\//.test(f));
    if (own) done(BUILD, `changed: ${own}`);
  }

  const entries = [...walk(site.routeRoot), ...(site.scripts ?? [])];
  const used = graph(entries);
  const hit = relevant.find((f) => used.has(f));
  if (hit) done(BUILD, `used by this site: ${hit}`);
  done(SKIP, `none of the ${relevant.length} changed files is used by this site`);
} catch (err) {
  console.log(`[netlify-ignore] ${surface}: build (check failed: ${err instanceof Error ? err.message : err})`);
  process.exit(BUILD);
}
