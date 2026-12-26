// R5-153: Verwaltungsgrenze statt Bounding-Box.
const test = require('node:test');
const assert = require('node:assert');

const FIELDS = ['lat', 'lon', 'place', 'amenity', 'name'];
const SQUARE = [[[2.0, 41.0], [2.1, 41.0], [2.1, 41.1], [2.0, 41.1], [2.0, 41.0]]];

test('Viertel außerhalb entfallen, Orte nahe der Grenze bleiben, ferne verschwinden', async () => {
  const { clipToBoundary } = await import('../scripts/city-data.mjs');
  const rows = [
    [41.05, 2.05, 'suburb', '', 'innen'],
    [41.05, 2.105, 'suburb', '', 'knapp draußen'], // ca. 420 m
    [41.05, 2.105, '', 'cafe', 'Café am Rand'],
    [41.05, 2.2, '', 'cafe', 'Umland'] // ca. 8 km
  ];
  const { rows: out, stats } = clipToBoundary(FIELDS, rows, SQUARE);
  assert.deepStrictEqual(out.map(r => [r[4], r[2]]), [['innen', 'suburb'], ['knapp draußen', ''], ['Café am Rand', '']]);
  assert.deepStrictEqual(stats, { areas: 1, rows: 1 });
  assert.deepStrictEqual(clipToBoundary(FIELDS, out, SQUARE).rows, out, 'zweiter Lauf ändert nichts');
  assert.strictEqual(clipToBoundary(FIELDS, rows, undefined).rows, rows, 'ohne Grenze unverändert');
});

test('Löcher zählen als außerhalb', async () => {
  const { clipToBoundary } = await import('../scripts/city-data.mjs');
  const hole = [[2.03, 41.03], [2.07, 41.03], [2.07, 41.07], [2.03, 41.07], [2.03, 41.03]];
  const { stats } = clipToBoundary(FIELDS, [[41.05, 2.05, 'suburb', '', 'Enklave']], [...SQUARE, hole]);
  assert.strictEqual(stats.rows, 1);
});

test('ringsOf: Polygon und MultiPolygon, sonst Fehler', async () => {
  const { ringsOf } = await import('../scripts/fetch-boundaries.mjs');
  assert.strictEqual(ringsOf({ type: 'Polygon', coordinates: SQUARE }).length, 1);
  assert.strictEqual(ringsOf({ type: 'MultiPolygon', coordinates: [SQUARE, SQUARE] }).length, 2);
  assert.throws(() => ringsOf({ type: 'Point', coordinates: [1, 2] }));
});
