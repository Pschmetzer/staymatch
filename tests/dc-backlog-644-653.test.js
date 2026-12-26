// IDEEN I-644 bis I-653 (Viertel-Finder und Plugin)
const test = require('node:test');
const assert = require('node:assert');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const area = (n, extra = {}) => ({ name: `a${n}`, centerDist: 0, counts: Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, k === 'chill' ? n : 0])), ...extra });

test('I-644: Mindestzahl an Orten wächst mit der Stadt (5 im Dorf, 20 in der Metropole)', () => {
  assert.equal(SM.minPlaces([6, 8, 20].map(n => area(n))), 5);
  assert.equal(SM.minPlaces([90, 100, 110].map(n => area(n))), 10);
  assert.equal(SM.minPlaces([400, 500, 600].map(n => area(n))), 20);
  const names = areas => SM.eligibleAreas(areas, [{ w: { chill: 1 } }]).withData.map(a => a.name);
  assert.deepEqual(names([4, 6, 8].map(n => area(n))), ['a6', 'a8']);
  assert.deepEqual(names([15, 500, 600].map(n => area(n))), ['a500', 'a600']);
});

test('I-645: Unterkünfte im Viertel, ohne Aussage bei Daten ohne Ferienwohnungen', () => {
  require('../web/insights.js');
  const I = globalThis.StayMatchInsights, at = (kind, lat) => ({ kind, lat, lon: 2 });
  const a = { lat: 41, lon: 2 }, far = Array.from({ length: 5 }, () => at('apartment', 41.1));
  assert.equal(I.lodging(a, [at('hostel', 41)], 800), null);
  assert.equal(I.lodging(a, far, 800), 0);
  assert.equal(I.lodging(a, [...far, at('guest_house', 41.001), at('pharmacy', 41)], 800), 1);
});

test('I-646: Hotel-Sterne im Umkreis als Median, erst ab drei Angaben', () => {
  const I = globalThis.StayMatchInsights, h = (stars, lat = 41) => ({ kind: 'hotel', lat, lon: 2, stars });
  const a = { lat: 41, lon: 2 };
  assert.equal(I.hotelStars(a, [h('4'), h('5'), h('3', 42), h(undefined)], 800), null);
  assert.deepEqual(I.hotelStars(a, [h('3'), h('4S'), h('5'), h('1', 42)], 800), { n: 3, stars: 4 });
  assert.deepEqual(I.hotelStars(a, [h('2'), h('3'), h('4'), h('5')], 800), { n: 4, stars: 3.5 });
  const rows = globalThis.StayMatchCore.splitRows([{ lat: '41', lon: '2', tourism: 'hotel', stars: '4' }], SM.categoriesOf);
  assert.equal(rows.extras[0].stars, '4');
});

test('I-648: Stabilitäts-Check mit 700 und 900 m markiert nur Viertel, deren Rang springt', () => {
  const I = globalThis.StayMatchInsights;
  // Viertel 0 hat seine Parks in 850 m: bei 700 m hinten, bei 900 m dabei
  const areas = Array.from({ length: 6 }, (_, i) => ({ name: `v${i}`, lat: 41 + i * 0.05, lon: 2 }));
  const park = (a, m, n) => Array.from({ length: n }, (_, j) => ({ lat: a.lat + m / 111320, lon: a.lon + j * 0.00002, cat: 'chill', tags: {} }));
  const pois = [...park(areas[0], 780, 40), ...areas.slice(1).flatMap((a, i) => park(a, 100, 12 - i))];
  SM.scoreAreas(areas, pois, 800);
  const ppl = [{ name: 'A', w: { chill: 1 } }], geo = { lat: 41, lon: 2 };
  SM.annotateCentre(areas, geo, 800);
  for (const a of areas) a.group = SM.groupScore(a.norm, ppl);
  const byTotal = SM.sortAreas(areas, 'fair'), v = { r: 800, sortMode: 'fair', okAreas: areas, byTotal, ranked: byTotal, ppl };
  const d = { areas, pois, geo, extras: [] };
  const hits = I.shaky(v, d, {});
  assert.deepEqual([...hits.keys()].map(a => a.name), ['v0']);
  assert.deepEqual(hits.get(areas[0]).map(x => x.r), [700, 900]);
  assert.equal(areas[0].counts.chill, 40, 'Originale bleiben unverändert');
  assert.equal(I.shaky({ ...v, sortMode: 'transit' }, d, {}).size, 0);
});
