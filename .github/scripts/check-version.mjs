// Prüft vor dem Release, ob überall dieselbe Version steht: Manifest, package.json und die Startseiten
// (softwareVersion im JSON-LD, Dateiname beim Download). Aufruf: node .github/scripts/check-version.mjs [v1.2.3]
// Mit Argument muss auch der Tag passen. STORE.md und die READMEs nennen keine Versionsnummer.
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const version = JSON.parse(read('extension/manifest.json')).version;
const tag = process.argv[2];
const errors = [];
const expect = (what, got) => { if (got !== version) errors.push(`${what}: ${got}, erwartet ${version} (extension/manifest.json)`); };

if (tag !== undefined) expect('Tag', tag.replace(/^v/, ''));
if (tag !== undefined && !tag.startsWith('v')) errors.push(`Tag ${tag} beginnt nicht mit "v"`);
expect('package.json', JSON.parse(read('package.json')).version);
for (const page of ['web/index.html', 'web/en.html']) {
  const html = read(page);
  const software = [...html.matchAll(/"softwareVersion"\s*:\s*"([^"]*)"/g)].map((m) => m[1]);
  if (!software.length) errors.push(`${page}: softwareVersion fehlt`);
  for (const v of software) expect(`${page} softwareVersion`, v);
  for (const [, v] of html.matchAll(/download="staymatch-([^"]*)\.zip"/g)) expect(`${page} Download-Name`, v);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`Version ${version} stimmt überall`);
