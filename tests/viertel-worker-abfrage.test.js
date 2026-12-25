// [dc-task:1629582615] Overpass-Abfrage und CATEGORIES gleichen sich ab; [dc-task:2825482562] Web Worker rechnet wie scoreAreas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('Abfrage: jeder Tag aus CATEGORIES steht in der Abfrage, und jeder Wert der Abfrage kommt aus CATEGORIES', () => {
  const q = C.overpassQuery([1, 2, 3, 4]);
  const fromCats = new Set();
  for (const cat of Object.values(C.CATEGORIES)) for (const [k, v] of cat.tags) fromCats.add(`${k}=${v}`);
  for (const [k, v] of C.EXTRA_TAGS) fromCats.add(`${k}=${v}`); // nur angezeigt, nie gewertet
  const inQuery = new Set();
  for (const m of q.matchAll(/\["(\w+)"(=|~)"([^"]+)"\]/g)) {
    if (m[1] === 'place') continue;
    const vals = m[2] === '=' ? [m[3]] : m[3].replace(/^\^\(|\)\$$/g, '').split('|');
    for (const v of vals) inQuery.add(`${m[1]}=${v}`);
  }
  assert.deepEqual([...inQuery].sort(), [...fromCats].sort());
  // Jeder Schlüssel der Kategorien hat eine Spalte in der Antwort
  for (const k of new Set([...fromCats].map(x => x.split('=')[0]))) assert.ok(C.FIELDS.includes(k), `Spalte ${k}`);
});

test('score-worker.js rechnet dasselbe wie scoreAreas im Hauptthread', () => {
  const areas = Array.from({ length: 12 }, (_, i) => ({ name: 'V' + i, lat: 41.38 + (i % 4) * 0.004, lon: 2.16 + Math.floor(i / 4) * 0.004 }));
  const cats = Object.keys(C.CATEGORIES);
  const pois = Array.from({ length: 300 }, (_, i) => ({ lat: 41.375 + (i * 37 % 100) / 5000, lon: 2.155 + (i * 53 % 100) / 5000, cat: cats[i % cats.length] }));
  const expected = SM.scoreAreas(areas.map(a => ({ ...a })), pois, 800);
  // Worker-Umgebung nachgestellt: self, importScripts (lädt die beiden Skripte in denselben Bereich), postMessage
  const sent = [];
  // In einem echten Worker ist self == globalThis: dieselbe Hülle nachstellen
  const ctx = vm.createContext({ URL, postMessage: m => sent.push(m) });
  vm.runInContext('globalThis.self = globalThis; self.location = { href: "https://x.test/score-worker.js?core=core.js&scoring=scoring.js" };', ctx);
  ctx.importScripts = (...fs_) => { for (const f of fs_) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8'), ctx); };
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'score-worker.js'), 'utf8'), ctx);
  const self = ctx;
  self.onmessage({ data: { type: 'data', areas: areas.map(a => ({ lat: a.lat, lon: a.lon })), pois } });
  self.onmessage({ data: { type: 'score', id: 7, radius: 800 } });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'scored'); assert.equal(sent[0].id, 7);
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0].res)), JSON.parse(JSON.stringify(expected.map(a => ({ counts: a.counts, sums: a.sums, nearSums: a.nearSums, nearest: a.nearest, norm: a.norm, nearNorm: a.nearNorm })))));
});

test('Kirchen und Paläste: Gotteshäuser zählen nur mit Wikidata, abgefragt werden nur diese; Paläste zählen immer', () => {
  assert.deepEqual(SM.categoriesOf({ amenity: 'place_of_worship', wikidata: 1 }), ['sights']);
  assert.deepEqual(SM.categoriesOf({ amenity: 'place_of_worship' }), []);
  assert.deepEqual(SM.categoriesOf({ amenity: 'place_of_worship', tourism: 'attraction' }), ['sights']);
  assert.deepEqual(SM.categoriesOf({ historic: 'palace' }), ['sights']);
  const q = C.overpassQuery([1, 2, 3, 4]);
  assert.match(q, /nwr\["amenity"="place_of_worship"\]\["wikidata"\]\(/);
  assert.equal(q.match(/place_of_worship/g).length, 1);
});
