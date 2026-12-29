// Zieht Zahl und Namen der vorab geladenen Städte nach (Datenschutztext, PRIVACY.md, READMEs, 404-Seite).
// Sonst scheitern die Tests, sobald der nächtliche Abruf eine neue Stadt bringt. Wiederholbar.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { EN } from './build-city-pages.mjs';

const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const quote = s => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

// cities: [{ key, name }] sortiert nach key. Gibt { Datei: neuer Text } zurück.
export function cityTexts(files, cities) {
  const n = cities.length, out = {};
  const sub = (f, re, to) => {
    const text = out[f] ?? files[f];
    if (!re.test(text)) throw new Error(`${f}: Stelle für die Städte fehlt (${re})`);
    out[f] = text.replace(re, to);
  };
  sub('web/datenschutz.html', /Für \d+ Städte \([^)]+\) sind die Orte vorab geladen/, () => `Für ${n} Städte (${cities.map(c => c.name).join(', ')}) sind die Orte vorab geladen`);
  sub('PRIVACY.md', /(`scripts\/prefetch-cities\.mjs`, derzeit )\d+\)/, `$1${n})`);
  sub('README.md', /\*\* \d+ cities prefetched/, `** ${n} cities prefetched`);
  sub('README.de.md', /\*\* \d+ Städte vorab geladen/, `** ${n} Städte vorab geladen`);
  sub('web/en/privacy.html', /\d+ cities are preloaded/, () => `${n} cities are preloaded`);
  sub('web/page404.js', /const cities = \{[^}]*\};/, () => `const cities = { ${cities.map(c => `${c.key}: ${quote(c.name)}`).join(', ')} };`);
  sub('web/page404.js', /const english = \{[^}]*\};/, () => `const english = { ${cities.filter(c => EN[c.key]).map(c => `${c.key}: [${quote(EN[c.key][1])}, ${quote(EN[c.key][0])}]`).join(', ')} };`);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const list = JSON.parse(read('scripts/cities.json'));
  const cities = Object.keys(list).filter(k => existsSync(new URL(`web/data/${k}.json`, root))).sort()
    .map(key => ({ key, name: JSON.parse(read(`web/data/${key}.json`)).city }));
  const names = ['web/en/privacy.html', 'web/datenschutz.html', 'PRIVACY.md', 'README.md', 'README.de.md', 'web/page404.js'];
  const files = Object.fromEntries(names.map(f => [f, read(f)]));
  for (const [f, text] of Object.entries(cityTexts(files, cities))) if (text !== files[f]) { writeFileSync(new URL(f, root), text); console.log(f, 'nachgezogen'); }
}
