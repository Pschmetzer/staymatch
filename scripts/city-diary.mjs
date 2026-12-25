#!/usr/bin/env node
// Daten-Tagebuch je Stadt (R7-732): Was hat sich zwischen zwei Abrufen derselben Stadt in OpenStreetMap geändert?
// Verglichen werden nur Orte mit Namen. „Neu“ heißt „neu in OpenStreetMap“, nicht „neu eröffnet“.
// Aufruf: node scripts/city-diary.mjs alt.json neu.json [--en]   (scripts/prefetch-cities.mjs ruft es selbst auf)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { expand } from './city-data.mjs';

const C = createRequire(import.meta.url)('../shared/core.js');

// Gruppen nach OSM-Tags: [Schlüssel, deutsch, englisch, Treffer]
const GROUPS = [
  ['bars', 'Bars und Pubs', 'Bars and pubs', t => ['bar', 'pub', 'biergarten'].includes(t.amenity)],
  ['cafes', 'Cafés', 'Cafés', t => t.amenity === 'cafe'],
  ['food', 'Restaurants und Imbisse', 'Restaurants and takeaways', t => ['restaurant', 'fast_food'].includes(t.amenity)],
  ['clubs', 'Clubs', 'Clubs', t => t.amenity === 'nightclub'],
  ['sights', 'Museen und Sehenswürdigkeiten', 'Museums and sights', t => ['museum', 'gallery', 'attraction'].includes(t.tourism)],
];
const SAME_M = 100; // gleicher Name so nah beieinander: derselbe Ort (verschoben oder als Fläche neu erfasst)
const MAX_NAMES = 8; // der Text landet im PR des Datenlaufs, der hat eine Längengrenze

function places(d, match) {
  const out = [];
  for (const t of C.fileTags(d)) {
    if (!t.name || !match(t)) continue;
    const p = { name: t.name, key: C.norm(t.name) || t.name, lat: +t.lat, lon: +t.lon };
    if (!out.some(q => q.key === p.key && C.distM(p, q) < SAME_M)) out.push(p);
  }
  return out;
}
const missingIn = (list, other) => list.filter(p => !other.some(q => q.key === p.key && C.distM(p, q) < SAME_M))
  .map(p => p.name).sort((a, b) => a.localeCompare(b, 'de'));

// Ergebnis: { comparable: false, reason } oder { comparable: true, city, from, to, groups: [{ key, added, gone }] }.
// Verschiedene Abfragen (queryHash) sind nicht vergleichbar: neu abgefragte Orte sähen sonst wie Neueröffnungen aus.
export function diffCity(before, after) {
  if (!before) return { comparable: false, reason: 'first' };
  const a = expand(before), b = expand(after);
  if (!a.queryHash || a.queryHash !== b.queryHash) return { comparable: false, reason: 'query' };
  if (b.t <= a.t) return { comparable: false, reason: 'time' };
  const groups = GROUPS.map(([key, , , match]) => {
    const x = places(a, match), y = places(b, match);
    return { key, added: missingIn(y, x), gone: missingIn(x, y) };
  }).filter(g => g.added.length || g.gone.length);
  return { comparable: true, city: b.city, from: a.t, to: b.t, groups };
}

// Namen kommen aus OpenStreetMap: Markdown und Erwähnungen (@name) entschärfen
const safe = s => String(s).replace(/[\\`*_[\]<>#|~]/g, '\\$&').replace(/@/g, '@\u200b').replace(/:\/\//g, ':\u200b//');

export function renderDiary(diff, lang = 'de') {
  if (!diff.comparable) return '';
  const de = lang !== 'en';
  const date = ms => { const s = new Date(ms).toISOString().slice(0, 10); return de ? s.split('-').reverse().join('.') : s; };
  const names = list => list.slice(0, MAX_NAMES).map(safe).join(', ') + (list.length > MAX_NAMES ? (de ? ` und ${list.length - MAX_NAMES} weitere` : ` and ${list.length - MAX_NAMES} more`) : '');
  const sections = diff.groups.map(g => {
    const [, gde, gen] = GROUPS.find(x => x[0] === g.key);
    return [`### ${de ? gde : gen}`,
      g.added.length ? `- ${de ? 'Neu in OpenStreetMap' : 'New in OpenStreetMap'} (${g.added.length}): ${names(g.added)}` : '',
      g.gone.length ? `- ${de ? 'Nicht mehr eingetragen' : 'No longer listed'} (${g.gone.length}): ${names(g.gone)}` : '',
    ].filter(Boolean).join('\n');
  });
  return [
    de ? `## Was sich in ${safe(diff.city)} in OpenStreetMap geändert hat (${date(diff.from)} bis ${date(diff.to)})`
      : `## What changed in ${safe(diff.city)} on OpenStreetMap (${date(diff.from)} to ${date(diff.to)})`,
    ...(sections.length ? sections : [de ? 'Keine Änderungen bei Orten mit Namen.' : 'No changes among named places.']),
    de ? 'Ein neuer oder fehlender Eintrag heißt nicht sicher, dass etwas eröffnet oder geschlossen hat: Auch Nachträge, Umbenennungen und Korrekturen zählen. Daten: © OpenStreetMap-Mitwirkende (ODbL 1.0).'
      : 'A new or missing entry does not necessarily mean a place opened or closed: late additions, renames and corrections count too. Data: © OpenStreetMap contributors (ODbL 1.0).',
  ].join('\n\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b] = process.argv.slice(2).filter(x => !x.startsWith('--'));
  if (!a || !b) { console.error('Aufruf: node scripts/city-diary.mjs alt.json neu.json [--en]'); process.exit(1); }
  const diff = diffCity(JSON.parse(readFileSync(a, 'utf8')), JSON.parse(readFileSync(b, 'utf8')));
  if (!diff.comparable) { console.error(diff.reason === 'query' ? 'Nicht vergleichbar: die Abfrage hat sich geändert.' : 'Nicht vergleichbar: kein älterer Stand.'); process.exit(1); }
  process.stdout.write(renderDiary(diff, process.argv.includes('--en') ? 'en' : 'de'));
}
