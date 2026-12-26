// R5-153: Orte außerhalb der Verwaltungsgrenze entfallen beim Aufbereiten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const load = () => import('../scripts/city-data.mjs');
// Quadrat 0..10 mit Loch 4..6, dazu eine Insel 20..21 (GeoJSON: [lon, lat])
const square = (a, b) => [[a, a], [b, a], [b, b], [a, b], [a, a]];
const geo = { type: 'MultiPolygon', coordinates: [[square(0, 10), square(4, 6)], [square(20, 21)]] };

test('R5-153: Punkt in Fläche, Loch und Teilfläche', async () => {
  const D = await load();
  const rings = D.ringsFromGeoJson(geo);
  assert.equal(rings.length, 3);
  assert.equal(D.insideRings(2, 2, rings), true);
  assert.equal(D.insideRings(5, 5, rings), false, 'Loch');
  assert.equal(D.insideRings(20.5, 20.5, rings), true, 'Insel');
  assert.equal(D.insideRings(15, 15, rings), false);
  assert.throws(() => D.ringsFromGeoJson({ type: 'Point', coordinates: [0, 0] }), /keine Fläche/);
});

test('R5-153: buildCity filtert nach der Grenze, ergänzte Viertel bleiben', async () => {
  const D = await load();
  const F = require('../shared/core.js').FIELDS;
  const row = (lat, lon) => F.map(f => (f === 'lat' ? lat : f === 'lon' ? lon : f === 'amenity' ? 'cafe' : ''));
  const meta = { t: 1, city: 'X', center: [2, 2], bbox: [0, 0, 30, 30], boundary: D.ringsFromGeoJson(geo), extras: { add: [{ name: 'Vorort', lat: 15, lon: 15 }] } };
  const { data, stats } = D.buildCity(meta, F, [row(2, 2), row(5, 5), row(15, 16)]);
  assert.equal(stats.beyond, 2);
  assert.deepEqual(data.rows.map(r => [r[0], r[1]]), [[2, 2], [15, 15]]);
});

test('R5-153: boundaries.json nennt je Stadt eine OSM-Relation', () => {
  const b = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'boundaries.json'), 'utf8'));
  for (const [key, v] of Object.entries(b)) assert.ok(Number.isInteger(v.relation) && v.relation > 0, key);
});
