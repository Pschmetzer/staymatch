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

const C = globalThis.StayMatchCore;
const at = (cat, north, tags = {}) => ({ lat: 48 + north / 111320, lon: 11, cat, tags });

test('R7-626 Auto: Weg zur Auffahrt und Parkhäuser; ohne Daten zählt die Kategorie nicht', () => {
  const q = C.overpassQuery([48, 11, 48.1, 11.1]);
  assert.match(q, /node\["highway"="motorway_junction"\]\(47\.9500,10\.9300,48\.1500,11\.1700\)/);
  assert.match(q, /"parking"~"\^\(multi-storey\|underground\)\$"/);
  assert.doesNotMatch(q, /pharmacy\|parking|parking\|/);
  assert.ok(Object.values(SM.PRESETS).every(p => p.w.car === 0), 'kein Typ wählt das Auto von sich aus');
  const areas = [{ lat: 48, lon: 11 }, { lat: 48 - 3000 / 111320, lon: 11 }];
  SM.scoreAreas(areas, [at('car', 1000, { highway: 'motorway_junction' }), at('car', 100), at('car', -100)], 800);
  assert.ok(Math.abs(areas[0].junction - 1000) < 10 && Math.abs(areas[1].junction - 4000) < 10);
  assert.deepEqual(areas.map(a => a.garages), [2, 0]);
  assert.ok(Math.abs(areas[0].norm.car - 1) < 0.01 && Math.abs(areas[1].norm.car - 0.15) < 0.01);
  SM.annotateCentre(areas, { lat: 48, lon: 11 });
  assert.equal(areas[0].norm.noCar, false);
  const old = [{ lat: 48, lon: 11 }];
  SM.annotateCentre(SM.scoreAreas(old, [at('food', 10)], 800), { lat: 48, lon: 11 });
  assert.equal(old[0].norm.noCar, true);
  assert.equal(SM.personScore(old[0].norm, { food: 1, car: 1 }), SM.personScore(old[0].norm, { food: 1 }));
});

test('R7-629 Kirchenglocken: christliche Kirchen bis 150 m, ohne bells=no; die Wertung bleibt', () => {
  const row = (north, extra) => ({ lat: String(48 + north / 111320), lon: '11', amenity: 'place_of_worship', religion: 'christian', ...extra });
  const q = C.overpassQuery([48, 11, 48.1, 11.1]);
  assert.match(q, /place_of_worship/);
  const d = SM.buildData([row(100), row(120, { bells: 'no' }), row(90, { religion: 'muslim' }), row(400)]);
  assert.equal(d.pois.length, 0, 'zählt in keiner Kategorie');
  const areas = [{ lat: 48, lon: 11 }, { lat: 48.01, lon: 11 }];
  SM.scoreAreas(areas, d.pois, 800);
  assert.deepEqual(areas.map(a => a.church), [1, 0]);
});

test('R7-630 Flugschneise: nur in Verlängerung der Bahn und unter 10 km', () => {
  assert.match(C.overpassQuery([48, 11, 48.1, 11.1]), /way\["aeroway"="runway"\]\(47\.9000,10\.8600,48\.2000,11\.2400\)/);
  const d = SM.buildData([{ lat: '48', lon: '11', aeroway: 'runway', ref: '09L/27R' }, { lat: '48.2', lon: '11', aeroway: 'runway' }]);
  const east = m => ({ lat: 48, lon: 11 + m / (111320 * Math.cos(48 * Math.PI / 180)) });
  const areas = [east(5000), east(-8000), east(12000), { lat: 48 + 3000 / 111320, lon: 11 }, { lat: 48.21, lon: 11 }];
  SM.scoreAreas(areas, d.pois, 800);
  assert.ok(Math.abs(areas[0].flight - 5000) < 20 && Math.abs(areas[1].flight - 8000) < 20);
  assert.deepEqual(areas.slice(2).map(a => a.flight), [null, null, null], 'zu weit, daneben, Bahn ohne Nummer');
});
