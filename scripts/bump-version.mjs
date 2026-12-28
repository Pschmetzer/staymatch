// Setzt eine neue Versionsnummer an allen Stellen und legt den CHANGELOG-Kopf an.
// Aufruf: node scripts/bump-version.mjs 0.5.1
// Stellen: package.json, extension/manifest.json, web/version.json, web/index.html und web/en.html (softwareVersion, Download-Name),
// CHANGELOG.md („[Unveröffentlicht]“ wird zur neuen Version) und daraus web/feed.xml.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderFeed, renderNews } from './build-feed.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Ersetzt alle Treffer; fehlt die Stelle, ist das ein Fehler (sonst bliebe unbemerkt die alte Version stehen)
function swap(text, file, re, value) {
  if (!text.match(re)) throw new Error(`${file}: Stelle ${re} nicht gefunden`);
  return text.replace(re, (_, before, after) => before + value + after);
}

export function bumpChangelog(text, version, date) {
  if (text.includes(`\n## [${version}]`)) throw new Error(`CHANGELOG.md hat schon einen Abschnitt ${version}`);
  const head = `## [${version}] - ${date}`;
  const open = /^## \[Unveröffentlicht\].*$/m;
  return open.test(text) ? text.replace(open, () => head) : text.replace(/^## /m, () => `${head}\n\n## `);
}

// Erst alles im Speicher ändern, dann schreiben: bei einem Fehler bleibt das Repo unverändert
export function bump(root, version, date) {
  if (!/^\d+\.\d+\.\d+$/.test(version || '')) throw new Error('Aufruf: node scripts/bump-version.mjs <x.y.z>');
  const read = (f) => readFileSync(path.join(root, f), 'utf8');
  const out = {};
  for (const f of ['package.json', 'extension/manifest.json', 'web/version.json']) out[f] = swap(read(f), f, /^(\s*"version":\s*")[^"]*(")/m, version);
  for (const f of ['web/index.html', 'web/en.html']) {
    const html = swap(read(f), f, /("softwareVersion"\s*:\s*")[^"]*(")/g, version);
    out[f] = swap(html, f, /(download="staymatch-)\d+\.\d+\.\d+(\.zip")/g, version)
      .replace(/(\(ZIP, v)\d+\.\d+\.\d+/g, (_, before) => before + version); // Beschriftung der Download-Knöpfe
  }
  out['CHANGELOG.md'] = bumpChangelog(read('CHANGELOG.md'), version, date);
  out['web/feed.xml'] = renderFeed(out['CHANGELOG.md']);
  out['web/neu.html'] = renderNews(out['CHANGELOG.md']);
  for (const [f, text] of Object.entries(out)) writeFileSync(path.join(root, f), text);
  return Object.keys(out);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const version = process.argv[2];
    const files = bump(ROOT, version, new Date().toISOString().slice(0, 10));
    console.log(`Version ${version} gesetzt in: ${files.join(', ')}`);
    console.log('Von Hand prüfen: CHANGELOG-Abschnitt, „gilt für Plugin-Version“ in web/datenschutz.html und web/en/privacy.html.');
  } catch (e) { console.error(e.message); process.exit(1); }
}
