// R6-253 bis R6-262: Leistung, Transparenz und Gruppenfunktionen im Viertel-Finder
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const at = { lat: 48.2, lon: 16.37 };
const poi = (name, cat, dLat = 0, tags = {}) => ({ name, cat, lat: at.lat + dLat, lon: at.lon, tags });

test('R6-254: „In der Nähe“ wird je Viertel, Umkreis und Kategorien nur einmal gesucht', () => {
  const a = { ...at };
  const pois = [poi('Bar B', 'party', 0.001), poi('Bar A', 'party', 0.002, { wikidata: 'Q1' }), poi('Bar A', 'party'), poi('Park', 'chill'), poi('Fern', 'party', 0.1)];
  const first = SM.highlights(a, pois, ['party'], 800);
  assert.deepEqual(first.map(p => p.name), ['Bar A', 'Bar B']);
  assert.equal(SM.highlights(a, pois, ['party'], 800), first, 'gleiche Eingaben: abgelegtes Ergebnis');
  assert.deepEqual(SM.highlights(a, pois, ['chill'], 800).map(p => p.name), ['Park']);
  assert.deepEqual(SM.highlights(a, pois, ['party'], 100).map(p => p.name), ['Bar A'], 'anderer Umkreis: neu gesucht');
  assert.deepEqual(SM.highlights(a, [], ['party'], 100), [], 'neue Daten: neu gesucht');
});

const { bootApp, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const saved = (w, k) => JSON.parse(w.localStorage.getItem(k));

test('R6-255: Deeplink übernimmt mehrere Typen und Wünsche', dom, () => {
  const w = bootApp({ url: 'http://localhost/app?c=Lissabon&t=party,chill,quiet&w=luxury,quiet' });
  const p = saved(w, 'sm_people');
  assert.deepEqual(p.map(x => x.type), ['party', 'chill', 'chill']);
  assert.ok(p[2].custom, '„quiet“ bringt die Ruhe-Regler mit');
  assert.deepEqual(saved(w, 'sm_wishes'), ['whole', 'luxury', 'quiet']);
  assert.equal(w.document.querySelector('#wishes input[value="luxury"]').checked, true);
  assert.equal(w.location.search, '');
});

test('R6-255: unbekannte Typen und Wünsche werden verworfen, n bleibt gültig', dom, () => {
  const w = bootApp({ url: 'http://localhost/app?c=Lissabon&n=3&t=__proto__,foodie&w=pool,<script>' });
  assert.deepEqual(saved(w, 'sm_people').map(x => x.type), ['foodie', 'chill', 'chill']);
  assert.equal(saved(w, 'sm_wishes'), null);
  assert.deepEqual(w.errors, []);
});

test('R6-256: „Wenig Daten“-Schwelle wächst mit der Fläche', () => {
  assert.deepEqual([500, 800, 1200, 2000].map(SM.thinMin), [12, 30, 68, 188]);
  const a = { counts: { food: 20 } };
  assert.equal(SM.thinShare([a], 500), 0);
  assert.equal(SM.thinShare([a]), 1, 'ohne Umkreis gilt 800 m');
  const pois = Array.from({ length: 20 }, (_, i) => poi('Ort ' + i, 'food'));
  assert.equal(SM.confidence({ ...at }, pois, 500).level, 'mid');
  assert.equal(SM.confidence({ ...at }, pois, 800).level, 'low');
});

test('R6-257: die Punkte im Chip ergeben genau den Wert (auch Ruhe, Ankerpunkt, nur Abneigungen)', () => {
  const keys = Object.keys(SM.CATEGORIES), sum = parts => parts.reduce((x, y) => x + y.pts, 0);
  const persons = [...Object.keys(SM.PRESETS).map(type => ({ type })), SM.typePerson('quiet'), { type: 'chill', custom: { party: -1, food: -0.4 } }];
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 200; n++) {
    const norm = Object.fromEntries(keys.map(k => [k, rnd()]));
    if (n % 2) Object.defineProperty(norm, 'quiet', { value: rnd() });
    if (n % 3 === 0) Object.defineProperty(norm, 'anchor', { value: rnd() });
    for (const raw of persons) {
      const p = { name: 'A', ...raw }, w = SM.weightsOf(p), score = SM.groupScore(norm, [p]).total;
      assert.equal(sum(SM.breakdown(norm, w, score, p)), score, `${n} ${JSON.stringify(raw)}`);
    }
  }
  assert.deepEqual(SM.breakdown({}, {}, 0, { name: 'A', type: 'chill' }), [], 'nichts gewählt: keine Zeilen');
});
