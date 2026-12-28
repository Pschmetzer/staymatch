// B14: Kirchen und andere Gotteshäuser mit Wikidata-Eintrag, Burgen und Paläste zählen für Sightseeing
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('Burgen und Paläste zählen für Sightseeing', () => {
  for (const historic of ['castle', 'palace']) assert.deepEqual(SM.categoriesOf({ historic }), ['sights'], historic);
});

test('Gotteshäuser zählen nur mit Wikidata-Eintrag, und nur einmal', () => {
  const church = { amenity: 'place_of_worship' };
  assert.deepEqual(SM.categoriesOf({ ...church, wikidata: 'Q12512' }), ['sights']);
  assert.deepEqual(SM.categoriesOf(church), []);
  assert.deepEqual(SM.categoriesOf({ ...church, wikidata: 'Q12512', tourism: 'attraction' }), ['sights']);
  assert.match(C.overpassQuery([1, 2, 3, 4]), /nwr\["amenity"="place_of_worship"\]\["wikidata"\]\(/);
});

test('Städtedaten behalten bekannte Kirchen und holen ihre Bekanntheit', async () => {
  const D = await import('../scripts/city-data.mjs');
  const fields = ['lat', 'lon', 'place', 'name', 'amenity', 'wikidata'];
  const rows = [[41.9, 12.5, '', 'Petersdom', 'place_of_worship', 'Q12512'], [41.9, 12.5, '', 'Kapelle', 'place_of_worship', '']];
  assert.deepEqual(D.fameIds(fields, rows), ['Q12512']);
  assert.deepEqual(D.normalizeRows(fields, rows, [41.8, 12.4, 42.0, 12.6]).rows.map(r => r[3]), ['Petersdom']);
});
