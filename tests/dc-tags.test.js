// Zusatz-Tags auf der Viertelkarte: nur was in OpenStreetMap eingetragen ist
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core.js');
require('../web/scoring.js');
const I = require('../web/insights.js');

const a = { lat: 50, lon: 10 };
const at = (m, cat, tags) => ({ lat: 50 + m / 111320, lon: 10, cat, tags });

test('vegan und vegetarisch: nur Lokale mit yes oder only im Umkreis', () => {
  const x = I.accessFacts(a, [
    at(10, 'food', { amenity: 'restaurant', 'diet:vegan': 'only' }),
    at(20, 'chill', { amenity: 'cafe', 'diet:vegetarian': 'yes' }),
    at(30, 'food', { amenity: 'restaurant', 'diet:vegan': 'no' }),
    at(2000, 'food', { amenity: 'restaurant', 'diet:vegan': 'yes' }),
  ], 800);
  assert.deepEqual([x.vegan, x.vegetarian], [1, 2]);
});

test('die Overpass-Abfrage holt die Zusatz-Spalten, ältere Dateien dürfen ohne sie sein', () => {
  for (const f of ['diet:vegan', 'diet:vegetarian']) {
    assert.ok(C.overpassQuery([0, 0, 1, 1]).includes(`"${f}"`), f);
    assert.ok(C.OPTIONAL_FIELDS.includes(f), f);
  }
});

test('Rollstuhl: yes von allen Orten mit Angabe, Haltestellen zählen dort nicht', () => {
  const x = I.accessFacts(a, [
    at(10, 'party', { wheelchair: 'yes' }), at(20, 'food', { wheelchair: 'no' }), at(30, 'food', { wheelchair: 'limited' }),
    at(40, 'sights', {}), at(50, 'transit', { wheelchair: 'yes' }),
  ], 800);
  assert.deepEqual(x.wheelchair, { yes: 1, known: 3 });
});

test('Rauchen: nur Bars, drinnen rauchfrei / Raucherraum / mit Rauchen', () => {
  const bar = (m, smoking, amenity = 'bar') => at(m, 'party', { amenity, smoking });
  const x = I.accessFacts(a, [bar(10, 'no'), bar(20, 'outside', 'pub'), bar(30, 'separated'), bar(40, 'yes'), bar(50, ''), at(60, 'food', { amenity: 'restaurant', smoking: 'no' })], 800);
  assert.deepEqual(x.smoking, { free: 2, room: 1, inside: 1 });
  assert.ok(C.overpassQuery([0, 0, 1, 1]).includes(',smoking,'));
});
