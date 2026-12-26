// Runde 5 (R5-158 bis R5-165): Rechnungen in insights.js und scoring.js, Anzeige in app-more.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, hasDom, web } = require('./helpers/app-dom.js');
require('../web/scoring.js');
const I = require('../web/insights.js');
const SM = globalThis.StayMatch;

const area = (name, scores, extra = {}) => ({ name, group: { scores }, ...extra });

test('Gegenspieler: das verschiedenste Paar und das Viertel mit dem kleinsten größten Verlust', () => {
  const ppl = [{ name: 'Party', w: { party: 1 } }, { name: 'Ruhe', w: { party: -1, chill: 1 } }, { name: 'Party 2', w: { party: 1 } }];
  const r = I.rivals([area('Laut', [90, 10, 90]), area('Still', [10, 90, 10]), area('Mitte', [70, 60, 70])], ppl);
  assert.equal(r.area.name, 'Mitte');
  assert.deepEqual(r.people.map(p => [p.name, p.at, p.best]), [['Party', 70, 90], ['Ruhe', 60, 90]]);
  assert.equal(I.rivals([area('X', [1, 1])], [ppl[0], ppl[2]]), null);
});

test('Punkt-Check: ein Viertelmittelpunkt bekommt denselben Wert wie das Viertel, die Viertel bleiben unverändert', () => {
  const areas = [{ lat: 41, lon: 2 }, { lat: 41.02, lon: 2 }, { lat: 41.04, lon: 2 }];
  const pois = areas.flatMap((a, i) => Array.from({ length: 20 * (i + 1) }, (_, j) => ({ lat: a.lat + j / 1e5, lon: a.lon, cat: j % 2 ? 'party' : 'chill' })));
  SM.scoreAreas(areas, pois, 800);
  const before = JSON.stringify(areas.map(a => a.norm)), ppl = [{ name: 'A', w: { party: 1, chill: 0.5 } }];
  const [p] = I.scorePoints(areas, pois, [{ lat: 41.02, lon: 2 }], { r: 800, geo: { lat: 41, lon: 2 }, ppl, fairness: 0.6 });
  assert.deepEqual(p.norm, areas[1].norm);
  assert.equal(p.places, 40);
  assert.equal(JSON.stringify(areas.map(a => a.norm)), before);
  assert.equal(I.heatGrid([0, 0, 1, 1], 4).length, 16);
  assert.deepEqual(I.heatGrid([1, 1, 0, 0]), []);
});

test('Einzelreisende: Nachtruhe, Heimweg und Alltag', () => {
  const at = (lat, cat) => ({ lat: 41 + lat / 111320, lon: 2, cat }), a = { lat: 41, lon: 2 };
  const pois = [at(400, 'transit'), at(100, 'party'), at(300, 'party'), at(-300, 'party')];
  const f = I.soloFacts(a, pois, [{ lat: 41 + 200 / 111320, lon: 2, kind: 'atm' }]);
  assert.deepEqual(f.night, { bars: 1, score: 90 });
  assert.deepEqual(f.rail, { m: 400, bars: 2 }); // die Bar in der Gegenrichtung liegt nicht am Weg
  assert.deepEqual(f.daily.map(x => [x.kind, x.m]), [['laundry', null], ['pharmacy', null], ['atm', 200]]);
  assert.equal(I.soloFacts(a, [], []).daily, null);
  assert.equal(I.soloFacts(a, [], []).rail, null);
});

test('Stufenfrei, Hunde, Spielplätze: nur Eingetragenes; Zusammenfassen verliert „stufenfrei“ nicht', () => {
  const a = { lat: 41, lon: 2 }, at = (m, cat, tags) => ({ lat: 41 + m / 111320, lon: 2, cat, tags });
  const pois = SM.dedupePois([at(300, 'transit', { railway: 'station' }), at(340, 'transit', { railway: 'subway_entrance', wheelchair: 'yes' }),
    at(50, 'chill', { leisure: 'park', dog: 'yes' }), at(60, 'kids', { leisure: 'playground' })]);
  const x = I.accessFacts(a, pois, 800);
  assert.deepEqual([x.stepFree.m, x.dogs, x.playgrounds], [300, 1, 1]);
  assert.equal(I.accessFacts(a, [at(10, 'transit', { railway: 'station' })], 800).stepFree, null);
  assert.equal(I.accessFacts(a, [at(10, 'transit', { wheelchair: 'no' })], 800).stepFree.m, null);
});

test('Exporte: GeoJSON mit lon/lat, KML ist escaped', () => {
  const a = [area('A & <B>', [], { lat: 41.5, lon: 2.5 })]; a[0].group.total = 77;
  const g = JSON.parse(I.toGeoJSON(a, { city: 'X', radius: 800 }));
  assert.deepEqual(g.features[0].geometry.coordinates, [2.5, 41.5]);
  assert.deepEqual(g.features[0].properties, { name: 'A & <B>', rank: 1, score: 77, radius_m: 800 });
  const k = I.toKML(a, { city: '"Y"' });
  assert.match(k, /<name>1\. A &amp; &lt;B&gt;<\/name>/);
  assert.match(k, /<coordinates>2\.5,41\.5<\/coordinates>/);
  assert.match(k, /StayMatch &quot;Y&quot;/);
});

test('Gewicht ×2 zählt im Schnitt wie zwei gleiche Personen, das Minimum bleibt', () => {
  const norm = { party: 1, chill: 0 };
  const A = { name: 'A', w: { party: 1 } }, B = { name: 'B', w: { chill: 1 } };
  const twice = SM.groupScore(norm, [{ ...A, times: 2 }, B], 0.5), dup = SM.groupScore(norm, [A, A, B], 0.5);
  assert.equal(twice.total, dup.total);
  assert.equal(twice.avg, dup.avg);
  assert.equal(twice.min, 0);
});

test('Gewicht übersteht Bereinigen und Teilen-Link, Unsinn fällt weg', () => {
  assert.equal(SM.cleanPerson({ name: 'A', times: 2 }).times, 2);
  for (const times of [1, 9, '2', -1]) assert.equal(SM.cleanPerson({ name: 'A', times }).times, undefined);
  const link = SM.shareEncode({ fairness: 0.6, people: [{ name: 'A', type: 'chill', times: 3 }, { name: 'B', type: 'party' }] });
  assert.deepEqual(SM.shareDecode(link).people.map(p => p.times), [3, undefined]);
});

test('Fairness-Streifen: Bänder lückenlos, Wechsel an der richtigen Stelle', () => {
  const ppl = [{ name: 'A' }, { name: 'B' }];
  const spread = area('Schnitt', [100, 40]), even = area('Gerecht', [60, 60]); // Schnitt 70/60, Minimum 40/60
  const bands = I.fairnessBands([spread, even], ppl);
  assert.deepEqual(bands.map(b => [b.area.name, b.from, b.to]), [['Schnitt', 0, 30], ['Gerecht', 40, 100]]);
  assert.deepEqual(I.fairnessBands([spread], [ppl[0]]), []);
});

const dom = { skip: !hasDom && 'jsdom fehlt' };
const boot = opt => { const w = bootApp(opt); for (const f of ['app-extra.js', 'gruppe.js', 'insights.js', 'app-more.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8') + `\n//# sourceURL=${f}`); return w; };

test('Oberfläche: Städtevorschläge, Streifen, Zeilen, Tabelle, Steckbrief-Box und Kürzel', dom, async () => {
  const w = boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill', times: 2 }] } });
  const $ = id => w.document.getElementById(id), key = k => (w.document.activeElement || w.document.body).dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  await until(() => $('cityList'));
  assert.ok([...$('cityList').options].some(o => o.value === 'Zürich'));
  assert.equal($('city').getAttribute('list'), 'cityList');
  await search(w, 'Wien');
  await until(() => $('results').querySelector('article') && !$('exports').hidden);
  assert.ok($('fairStrip').textContent.includes('%'));
  assert.ok($('rivals').textContent.includes('Lena'));
  w.document.activeElement.blur();
  key('j'); assert.equal(w.document.activeElement.id, 'area-0');
  key('j'); assert.equal(w.document.activeElement.id, 'area-1');
  key('k'); assert.equal(w.document.activeElement.id, 'area-0');
  key('f'); assert.equal($('favCount').textContent, '1');
  key('/'); assert.equal(w.document.activeElement.id, 'city');
  key('j'); assert.equal(w.document.activeElement.id, 'city', 'beim Tippen keine Kürzel');
  $('compactOn').checked = true; $('compactOn').dispatchEvent(new w.Event('change'));
  assert.equal($('compactTable').querySelectorAll('tbody tr').length, $('results').querySelectorAll('article').length);
  let copied = ''; Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async s => { copied = s; } } });
  await $('exText').onclick();
  assert.match(copied, /Reise-Steckbrief Wien[\s\S]*1\. [\s\S]*airbnb/);
  assert.deepEqual(w.errors, []);
});

test('accessFacts: LGBTQ+ nur ausdrücklich eingetragene Orte im Umkreis, je Ort einmal', () => {
  const a = { lat: 48, lon: 11 };
  const p = (dLat, cat, name, lgbtq) => ({ lat: 48 + dLat, lon: 11, cat, name, tags: { lgbtq } });
  const pois = [p(0.001, 'party', 'A', 'primary'), p(0.001, 'clubs', 'A', 'primary'), p(0.002, 'chill', 'B', 'welcome'), p(0.002, 'food', 'C', 'no'), p(0.05, 'party', 'Weit', 'yes')];
  assert.deepEqual(I.accessFacts(a, pois, 800).lgbtq, { n: 2, names: ['A', 'B'] });
});
