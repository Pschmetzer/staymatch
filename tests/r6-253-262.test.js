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
