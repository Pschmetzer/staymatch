// Highlights nach Kategorie (IDEEN 105): gruppiert, höchstens drei je Kategorie, Links zu OSM und Google Maps.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const S = globalThis.StayMatch;

const a = { lat: 48, lon: 16 };
const poi = (name, cat, dLat = 0.001, tags = {}) => ({ name, cat, lat: 48 + dLat, lon: 16, tags });

test('highlightGroups: je Kategorie getrennt, Bekanntes zuerst, ohne Doppelte und höchstens drei', () => {
  const pois = [poi('A', 'party'), poi('B', 'party', 0.002), poi('C', 'party', 0.003), poi('Berühmt', 'party', 0.004, { wikidata: 1 }),
    poi('A', 'party', 0.0012), poi('Park', 'chill'), poi('Weit weg', 'chill', 0.5), poi('Fremd', 'food')];
  const got = S.highlightGroups(a, pois, ['party', 'chill', 'sights'], 800).map(([k, l]) => [k, l.map(p => p.name)]);
  assert.deepEqual(got, [['party', ['Berühmt', 'A', 'B']], ['chill', ['Park']]]);
});
