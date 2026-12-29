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

test('highlightGroups: Sehenswürdigkeiten zuerst, Cafés hinter Parks (Wikidata-Café bleibt vorn)', () => {
  const pois = [poi('Café nah', 'chill', 0.0005, { amenity: 'cafe' }), poi('Café 2', 'chill', 0.001, { amenity: 'cafe' }), poi('Café 3', 'chill', 0.0015, { amenity: 'cafe' }),
    poi('Park', 'chill', 0.003), poi('Bekanntes Café', 'chill', 0.004, { amenity: 'cafe', wikidata: 1 }), poi('Dom', 'sights', 0.005)];
  const got = S.highlightGroups(a, pois, ['chill', 'sights'], 800).map(([k, l]) => [k, l.map(p => p.name)]);
  assert.deepEqual(got, [['sights', ['Dom']], ['chill', ['Bekanntes Café', 'Park', 'Café nah']]]);
});

test('R4-920: Restaurants nur bei klarem Essens-Wunsch, nie eine Kategorie, die niemand will', () => {
  const used = ['party', 'chill', 'sights', 'food', 'transit', 'clubs'];
  const person = (w) => ({ w });
  assert.deepEqual(S.highlightCats(['sights'], used, [person(S.PRESETS.foodie.w)]), ['sights', 'food']);
  assert.deepEqual(S.highlightCats(['sights'], used, [person(S.PRESETS.sights.w)]), ['sights']);
  assert.deepEqual(S.highlightCats([], used, [person({ party: -1, chill: 1, food: 0.5 })]), ['chill']);
  assert.ok(S.highlightCats(['party'], used, [person(S.PRESETS.nightowl.w)]).includes('clubs'));
});
