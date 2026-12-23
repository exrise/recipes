// Runs in CI before publishing (called from build-index.mjs). Gives the site's code a version made from its contents:
// writes version.json, puts the version into the pages and into the addresses of their scripts and styles,
// so a new release never meets old files from the browser cache. The result is published, not committed.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = readdirSync(root).filter((f) => /\.(html|js|css|svg|png|webmanifest)$/.test(f)).sort();
const hash = createHash('sha256');
for (const f of code) hash.update(f).update(readFileSync(join(root, f)));
const version = hash.digest('hex').slice(0, 10);

for (const f of code.filter((x) => x.endsWith('.html'))) {
  const html = readFileSync(join(root, f), 'utf8');
  const out = html
    .replace(/(<meta name="site-version" content=")[^"]*"/, `$1${version}"`)
    .replace(/((?:src|href)="|eng\.src = ')([\w-]+\.(?:js|css))(["'])/g, `$1$2?v=${version}$3`);
  if (!out.includes(`content="${version}"`)) throw new Error(`${f}: no site-version meta tag`);
  writeFileSync(join(root, f), out);
}
writeFileSync(join(root, 'version.json'), JSON.stringify({ version }) + '\n');
console.log('site version: ' + version);
