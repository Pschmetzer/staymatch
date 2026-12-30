// R5-28 bis R5-30: Index-Schlüssel mit Leerzeichen, Auswahl im Formular, älterer Cache als Rückfall
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const app = fs.readFileSync(__dirname + '/../web/app.js', 'utf8');

test('R5-28: doppelte Leerzeichen und Landeszusatz finden dieselbe Vorab-Datei', () => {
  const idx = JSON.parse(fs.readFileSync(__dirname + '/../web/data/index.json', 'utf8'));
  const f = idx.barcelona;
  assert.ok(f);
  for (const q of ['Barcelona, Spanien', 'Barcelona ,  Spanien', '  Barcelona   (Spanien) ']) assert.equal(SM.cityKeys(q).map(k => idx[k]).find(Boolean), f, q);
  assert.deepEqual(SM.cityKeys('Rom,   Italien').slice(0, 1), ['rom,   italien'.replace(/\s+/g, ' ')]);
});

test('R5-29: gewählter Ort wird ins Feld übernommen, bevor gesucht wird', () => {
  assert.match(app, /\$\('city'\)\.value = choiceLabel\(choices\[\+b\.dataset\.i\]\); saveForm\(\);\s*run\(choices/);
});

test('R5-30: älterer Cache bleibt als Rückfall liegen und wird mit Hinweis gezeigt', () => {
  assert.match(app, /cacheGet\(cacheKey, CACHE_KEEP\)/);
  assert.match(app, /SMCache\.prune\(CACHE_KEEP\)/);
  assert.match(app, /staleNote/);
});

test('R5-30: Rückfallstand schreibt Favoriten nicht um, Hinweis bleibt beim Tippen', () => {
  assert.match(app, /if \(!staleNote\) migrateKeys\(state\.lastData\)/);
  assert.match(app, /L\.staleNote \|\| age/);
  assert.match(app, /saveForm\(\); markCity\(false\);\s+renderStale\(\);/);
});

const { bootApp, search, hasDom } = require('./helpers/app-dom.js');

test('Cache je OSM-ID: abweichende Bounding-Box derselben Stadt lädt nicht doppelt', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  let shift = 0, overpass = 0;
  const json = v => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => v, text: async () => JSON.stringify(v) });
  const w = bootApp({ fetch: async u => {
    if (u.includes('nominatim')) {
      shift += 0.002;
      return json([{ osm_type: 'relation', osm_id: 62422, lat: '52.5', lon: '13.4', importance: 0.8, addresstype: 'city', display_name: 'Testheim, Deutschland', boundingbox: [52.45 + shift, 52.55 + shift, 13.3, 13.5].map(String) }]);
    }
    if (u.includes('interpreter')) { overpass++; return { ok: true, status: 200, headers: { get: () => null }, text: async () => '@lat|@lon\n' }; }
  } });
  await search(w, 'Testheim');
  const keys = () => Object.keys(w.localStorage).filter(k => k.startsWith('sm_osm4_'));
  assert.deepEqual(keys(), ['sm_osm4_relation/62422']);
  const first = overpass;
  await search(w, 'Testheim, Deutschland');
  assert.equal(overpass, first, 'zweite Suche kommt aus dem Speicher');
  assert.deepEqual(keys(), ['sm_osm4_relation/62422']);
});

test('Cache je OSM-ID: deutlich andere Fläche lädt neu, leicht andere löscht keine Favoriten', () => {
  const box = [52.4, 13.3, 52.5, 13.5];
  assert.ok(globalThis.StayMatch.sameArea({ b: [52.402, 13.3, 52.502, 13.5] }, box));
  assert.equal(globalThis.StayMatch.sameArea({ b: [52.45, 13.35, 52.48, 13.4] }, box), null);
  assert.match(app, /snapshot: \(!!pre && !cacheKey\) \|\| !!moved/);
});
