// Reisemodi (modus.js): Abfrage und Rangfolge
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../web/modus.js');
const { distM } = require('../web/core.js');

const areas = [{ name: 'A', lat: 41.9, lon: 12.5 }, { name: 'B', lat: 41.95, lon: 12.5 }];
const el = (a, tags) => ({ lat: a.lat, lon: a.lon, tags });

test('Abfrage: jede Klausel je Viertel mit Umkreis', () => {
  const q = M.query('access', areas, 800);
  assert.equal(q.match(/around:800,41\.90000,12\.50000/g).length, 3);
  assert.match(q, /^\[out:json\]\[timeout:60\];\(.*\);out tags center;$/);
});

test('Barrierefrei: Viertel mit stufenfreier Station zuerst, Angaben je Viertel', () => {
  const [a, b] = areas;
  const r = M.rankFacts('access', areas, [
    el(a, { amenity: 'cafe', wheelchair: 'yes' }), el(a, { amenity: 'bar', wheelchair: 'no' }),
    el(b, { railway: 'station', wheelchair: 'yes' }), el(b, { amenity: 'toilets', wheelchair: 'yes' }), { center: { lat: b.lat, lon: b.lon }, tags: { shop: 'supermarket', wheelchair: 'limited' } },
  ], 800, distM);
  assert.deepEqual(r.map(x => x.area.name), ['B', 'A']);
  assert.deepEqual(r[0].facts, { stations: 1, yes: 1, limited: 1, no: 0, toilets: 1 });
  assert.equal(r[1].facts.no, 1);
});
