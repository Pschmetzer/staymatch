// R6-193 bis R6-202: Datenbereinigung und Gruppenwertung
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const row = (lat, lon, tags) => ({ lat: String(lat), lon: String(lon), ...tags });
const hood = (lat, lon, name) => row(lat, lon, { place: 'neighbourhood', name });

test('R6-193: Themenbereiche eines Freizeitparks sind keine Viertel', () => {
  const park = row(40.41148, -3.74973, { tourism: 'theme_park', name: 'Park' });
  const inside = [hood(40.40994, -3.75207, 'Nickelodeon Land'), hood(40.41178, -3.75152, 'Naturaleza'), hood(40.41263, -3.74891, 'Maquinismo')];
  const names = tags => SM.buildData(tags).areas.map(a => a.name);
  assert.deepEqual(names([park, ...inside, hood(40.43, -3.75, 'Echt')]), ['Echt']);
  assert.equal(names([park, ...inside.slice(0, 2)]).length, 2, 'zwei Viertel neben einem Park bleiben');
  assert.equal(names([row(40.41148, -3.74973, { tourism: 'zoo' }), ...inside]).length, 3, 'Zoo: Viertel bleiben');
});

test('R6-194: Knoten und Fläche desselben Orts werden beim Abruf eine Zeile', async () => {
  const D = await import('../scripts/city-data.mjs');
  const F = C.FIELDS, mk = (lat, o) => F.map(f => f === 'lat' ? lat : f === 'lon' ? 12.5 : o[f] || '');
  const cafe = { name: 'Bar A', amenity: 'cafe' };
  const rows = [mk(41.9, cafe), mk(41.90015, { ...cafe, wikidata: 'Q1' }), mk(41.9, { name: 'Bar A', amenity: 'bar' }),
    mk(41.901, cafe), mk(41.9, { amenity: 'cafe' }), mk(41.9, { amenity: 'cafe' })];
  const r = D.mergeDuplicates(F, rows);
  assert.equal(r.merged, 1);
  assert.equal(r.rows[0][F.indexOf('wikidata')], 'Q1');
  assert.equal(rows[0][F.indexOf('wikidata')], '', 'Eingabe bleibt unverändert');
});

test('R6-196: Fähr- und Busbahnhöfe zählen nicht als Bahn', () => {
  assert.deepEqual(SM.categoriesOf({ amenity: 'ferry_terminal', public_transport: 'station' }), []);
  assert.deepEqual(SM.categoriesOf({ amenity: 'bus_station', public_transport: 'station' }), []);
  assert.deepEqual(SM.categoriesOf({ railway: 'station', public_transport: 'station' }), ['transit']);
});

test('R6-197: Haltepunkte und Standseilbahnen zählen als ÖPNV und stehen in der Abfrage', () => {
  for (const v of ['halt', 'funicular']) assert.deepEqual(SM.categoriesOf({ railway: v }), ['transit']);
  assert.match(C.overpassQuery([1, 2, 3, 4]), /node\["railway"~"\^\([^)]*halt\|funicular/);
});

test('R6-198: Namen mit „|“ bleiben bei Abfrage und Auswertung erhalten', () => {
  assert.ok(C.overpassQuery([1, 2, 3, 4]).includes(';true;"\t")'));
  const line = C.FIELDS.map(f => (f === 'name' ? 'Bar | Lounge' : '1')).join('\t');
  const r = C.parseOverpassCsv(`@lat\t@lon\n${line}\n`);
  assert.equal(r.dropped, 0);
  assert.equal(r.rows[0][C.FIELDS.indexOf('name')], 'Bar | Lounge');
});

test('R6-201: ohne Viertel entstehen Ersatzgegenden, zu wenige Orte bleiben ohne', () => {
  const at = (lat, i) => row(lat + i * 0.00004, 10.001, { amenity: 'restaurant', name: `R ${lat} ${i}` });
  const two = [50, 50.02].flatMap(lat => Array.from({ length: 11 }, (_, i) => at(lat, i)));
  assert.equal(SM.buildData(two).areas.filter(a => a.pseudo).length, 2);
  assert.deepEqual(SM.buildData(two.slice(0, 9)).areas, []);
  assert.match(SM.airbnbUrl({ lat: 50, lon: 10, name: '', city: 'Ulm' }), /\/s\/Ulm\/homes/);
});

test('R6-202: eine Person ohne Wünsche zieht die Gruppe nicht auf 0', () => {
  const norm = { party: 1, chill: 0.2 };
  const zero = { name: 'Null', custom: Object.fromEntries(Object.keys(C.CATEGORIES).map(k => [k, 0])) };
  const tom = { name: 'Tom', type: 'party' };
  const alone = SM.groupScore(norm, [tom]), both = SM.groupScore(norm, [zero, tom]);
  assert.equal(both.total, alone.total);
  assert.deepEqual(both.scores, [0, alone.scores[0]]);
  const s = SM.summary({ norm, counts: {}, group: both }, [zero, tom]);
  assert.ok(!s.includes('Null'), s);
  assert.equal(SM.groupScore(norm, [zero]).total, 0, 'niemand hat gewählt: wie bisher 0');
});
