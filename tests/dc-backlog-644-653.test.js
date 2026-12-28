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

test('I-649: Steigungen zählen nur mit dem Wunsch „Wenig Treppen“', async () => {
  const flat = { party: 0, chill: 1 }, norm = slope => Object.defineProperty({ chill: 1 }, 'slope', { value: slope });
  const at = (slope, hill) => SM.groupScore(norm(slope), [{ name: 'A', w: flat, hill }]).total;
  assert.equal(at(15, false), 100); assert.equal(at(5, true), 100);
  assert.equal(at(10, true), 95); assert.equal(at(20, true), 90);
  assert.deepEqual(SM.breakdown(norm(20), flat, 90, { hill: true }).map(x => x.pts), [100, -10]);
  const { slopePercent, applySlopes } = await import('../scripts/slope.mjs');
  const ramp = (lat) => (lat - 38) * 111320 * 0.1; // 10 % nach Norden
  assert.ok(Math.abs(slopePercent((lat) => ramp(lat), { lat: 38.7, lon: -9 }) - 10) < 0.1);
  assert.equal(slopePercent(() => null, { lat: 38.7, lon: -9 }), null);
  const r = applySlopes(['lat', 'lon', 'place', 'name'], [[38.7, -9, 'suburb', 'Alfama'], [38.7, -9, '', 'Bar']], ramp);
  assert.deepEqual(r.rows.map(x => x[4]), [11, '']);
  assert.equal(globalThis.StayMatchCore.splitRows([{ lat: '38.7', lon: '-9', place: 'suburb', name: 'Alfama', slope: 11 }], SM.categoriesOf).areas[0].slope, 10);
});

test('I-650: Baustellen zählen in den Lärmwert (Vorab-Abruf)', async () => {
  const D = await import('../scripts/city-data.mjs');
  const q = D.enrichQuery([1, 2, 3, 4]);
  assert.match(q, /way\["highway"="construction"\]/); assert.match(q, /nwr\["landuse"="construction"\]/);
  const fields = ['lat', 'lon', 'place', 'name', 'amenity', 'leisure', 'wikidata'], rows = [[41, 2, 'suburb', 'A', '', '', '']];
  const noise = els => { const r = D.applyEnrichment(fields, rows, els); return r.rows[0][r.fields.indexOf('noise')]; };
  const site = { tags: { landuse: 'construction' }, center: { lat: 41.0005, lon: 2 } };
  assert.equal(noise([site]), 31);
  assert.equal(noise([site, { tags: { highway: 'construction' }, geometry: [{ lat: 41, lon: 1.9995 }, { lat: 41, lon: 2.0005 }] }]), 39);
  assert.equal(noise([{ tags: { landuse: 'construction' }, center: { lat: 41.01, lon: 2 } }]), 1);
});

test('I-651: Plakette „Alle ≥ 60“ nur, wenn in der Gruppe niemand darunter liegt', () => {
  const card = (scores) => {
    const areas = SM.scoreAreas([{ name: 'A', lat: 41, lon: 2 }], [], 800);
    SM.annotateCentre(areas, { lat: 41, lon: 2 }, 800);
    const a = Object.assign(areas[0], { group: { scores, min: Math.min(...scores), total: 70, avg: 70 } });
    const ppl = scores.map((_, i) => ({ name: `p${i}`, w: { chill: 1 } }));
    return SM.cardHtml(a, 0, { ranked: [a], byTotal: [a], pool: [a], pois: [], ppl, r: 800, stats: SM.cityStats([a]), medCentre: 0, awards: [[]], minDist: 1200, relevant: [] }, { url: '#', key: 'a', fav: false, cmp: false, sortMode: 'fair' });
  };
  assert.match(card([60, 90]), /Alle ≥ 60/);
  assert.doesNotMatch(card([59, 90]), /Alle ≥ 60/);
  assert.doesNotMatch(card([90]), /Alle ≥ 60/);
});

test('I-652: Plugin gibt früher angesehene Lagen nur auf Wunsch weiter, das Viertel zählt dann weniger', async () => {
  const fs = require('node:fs'), vm = require('node:vm'), DAY = 864e5;
  const src = fs.readFileSync(require('node:path').join(__dirname, '..', 'extension', 'bridge.js'), 'utf8');
  const all = { 'l:1': { visits: 1, visitAt: Date.now() - 30 * DAY, lat: 41.12345, lon: 2.1, title: 'geheim' }, 'l:2': { visits: 1, visitAt: Date.now(), lat: 42, lon: 2 }, 'l:3': { visits: 0, lastSeen: 1, lat: 43, lon: 2 } };
  const run = async ls => {
    const localStorage = { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = v; }, removeItem: k => { delete ls[k]; } };
    vm.runInNewContext(src, { localStorage, Event, chrome: { storage: { local: { get: () => Promise.resolve(all), set() {}, remove() {} } } }, window: { addEventListener() {}, dispatchEvent() {} }, document: { documentElement: { dataset: {} } } });
    await new Promise(r => setImmediate(r));
    return ls;
  };
  assert.equal((await run({ sm_fresh: 'true' })).sm_visited, '[[41.123,2.1]]');
  assert.equal((await run({})).sm_visited, undefined);
  assert.equal((await run({ sm_fresh: 'false', sm_visited: '[[1,2]]' })).sm_visited, undefined);
  const area = () => { const a = SM.scoreAreas([{ name: 'A', lat: 41.124, lon: 2.1 }], [], 800); SM.annotateCentre(a, { lat: 41, lon: 2 }, 800); return a[0]; };
  const total = a => SM.groupScore(a.norm, [{ name: 'x', w: { chill: -1 } }]).total;
  SM.setVisited([[41.123, 2.1]]);
  const seen = area();
  SM.setVisited([]);
  assert.equal(total(area()), 100); assert.equal(total(seen), 90); assert.equal(seen.visited, true);
});
