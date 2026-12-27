// Wählt die Städte für den nächtlichen Abruf (.github/workflows/prefetch-cities.yml) und gibt ihre Namen aus.
// Erst die noch fehlenden aus scripts/target-cities.json (51 Städte zusammen mit den vorhandenen), dann die,
// deren Daten älter als 60 Tage sind. Wenige je Nacht: die Overpass-Server sind freiwillig betrieben.
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const PER_NIGHT = 3, MAX_AGE = 60 * 864e5;

// Eine Stadt aus boundaries.json, deren Datei noch ungefiltert ist, gilt sofort als alt (R5-153)
export const stampOf = (file, qid) => (qid && !file.boundary ? 0 : file.t);

// have: [{ key, t }] vorhandene Dateien; targets: Schlüssel der Wunschliste; day: Tageszähler.
// Fehlende rücken jede Nacht weiter: eine Stadt, die immer scheitert, blockiert die anderen nicht.
export function pickCities(have, targets, now = Date.now(), n = PER_NIGHT, day = Math.floor(now / 864e5)) {
  const rotate = list => list.length <= n ? list : Array.from({ length: n }, (_, i) => list[(day * n + i) % list.length]);
  const known = new Set(have.map(h => h.key));
  const missing = targets.filter(k => !known.has(k));
  const old = have.filter(h => now - h.t > MAX_AGE).sort((a, b) => a.t - b.t).map(h => h.key);
  const first = rotate(missing);
  return [...first, ...rotate(old).slice(0, n - first.length)];
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
  const list = read('cities.json'), bounds = read('boundaries.json'), targets = Object.keys(read('target-cities.json'));
  const have = Object.keys(list).filter(k => existsSync(new URL(`../web/data/${k}.json`, import.meta.url)))
    .map(key => ({ key, t: stampOf(read(`../web/data/${key}.json`), bounds[key]) }));
  console.log(pickCities(have, targets).join(' '));
}
