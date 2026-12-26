// R7-621 bis R7-630: Gastgeber, Wasser, Auto, Sonntag, Lärm.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('R7-622 Leitungswasser: je Land, unbekanntes Land ohne Aussage', () => {
  for (const c of ['Wien', 'Zürich', 'Warschau', 'Rom, Italien', 'Palma']) assert.match(SM.tapWaterNote(SM.cityCountry(c)), /trinkbar/, c);
  assert.equal(SM.tapWaterNote(SM.cityCountry('Kairo')), '');
  assert.equal(SM.tapWaterNote(SM.cityCountry('Paris, Texas')), '');
});

test('R7-628 Sonntagsankunft: je Land, unbekannt = allgemeiner Hinweis, werktags nichts', () => {
  const su = c => SM.sundayNote('2026-11-15', SM.cityCountry(c));
  assert.match(su('Wien'), /fast alle Läden zu/);
  assert.match(su('Paris'), /viele Läden zu/);
  assert.equal(su('Rom'), '');
  assert.match(su('Kairo'), /In manchen Ländern/);
  assert.equal(SM.sundayNote('2026-11-16', 'de'), '');
});

require('../web/insights.js');
const I = globalThis.StayMatchInsights;

test('R7-623 Umweltzone/ZTL: Abfrage, Geometrie und Punkt-in-Fläche (mit Loch und geteiltem Rand)', () => {
  const q = I.zoneQuery([41.8, 12.4, 42, 12.6], { lat: 41.9, lon: 12.5 });
  assert.match(q, /is_in\(41\.9000,12\.5000\)/);
  assert.match(q, /limited_traffic_zone/);
  const g = pts => pts.map(([lat, lon]) => ({ lat, lon }));
  const zones = I.parseZones([{ type: 'relation', tags: { boundary: 'low_emission_zone', name: 'LEZ' }, members: [
    { type: 'way', role: 'outer', geometry: g([[0, 0], [0, 10], [10, 10]]) }, { type: 'way', role: 'outer', geometry: g([[10, 10], [10, 0], [0, 0]]) },
    { type: 'way', role: 'inner', geometry: g([[4, 4], [4, 6], [6, 6], [6, 4], [4, 4]]) }] }, { type: 'node', tags: {} }]);
  assert.equal(zones.length, 1);
  assert.equal(I.zonesAt({ lat: 2, lon: 2 }, zones).length, 1);
  assert.equal(I.zonesAt({ lat: 5, lon: 5 }, zones).length, 0, 'Loch');
  assert.equal(I.zonesAt({ lat: 12, lon: 5 }, zones).length, 0);
});
