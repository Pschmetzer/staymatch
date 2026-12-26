// Backlog I-52 ff.: absolute Schwellen und weitere Verfeinerungen der Viertel-Wertung
const test = require('node:test');
const assert = require('node:assert');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const A = () => ({ name: 'A', lat: 41.4, lon: 2.16 });
const at = (cat, n, tags) => Array.from({ length: n }, () => ({ lat: 41.4003, lon: 2.16, cat, tags }));

test('absolute Schwelle: die einzige Bar im Dorf gibt nicht volle Party-Punkte', () => {
  const [a] = SM.scoreAreas([A()], at('party', 1), 800);
  assert.ok(a.norm.party < 0.3, String(a.norm.party));
  const [b] = SM.scoreAreas([A()], at('party', 30), 800);
  assert.ok(b.norm.party >= 0.9, String(b.norm.party));
  assert.ok(SM.refFloor('party', 500) < SM.refFloor('party', 800));
});

test('Parks nach Fläche: großer Park zählt mehr, ohne Flächenangabe wie bisher', () => {
  const sum = tags => SM.scoreAreas([A()], at('chill', 1, tags), 800)[0].sums.chill;
  const plain = sum({ leisure: 'park' });
  assert.ok(sum({ leisure: 'park', area: 2000000 }) > 3 * plain);
  assert.ok(sum({ leisure: 'park', area: 200 }) < 0.5 * plain);
});

test('Zusatzdaten: Parkfläche wird der Zeile zugeordnet und übersteht das Speichern', async () => {
  const D = await import('../scripts/city-data.mjs');
  const fields = ['lat', 'lon', 'place', 'name', 'leisure'];
  const r = D.applyEnrichment(fields, [[41.4, 2.16, '', 'Park', 'park']], [{ tags: { leisure: 'park' }, bounds: { minlat: 41.399, maxlat: 41.401, minlon: 2.159, maxlon: 2.161 } }]);
  const i = r.fields.indexOf('area');
  assert.ok(r.rows[0][i] > 15000 && r.rows[0][i] < 30000, String(r.rows[0][i]));
  const file = JSON.parse(D.serialize({ v: D.VERSION, fields: r.fields, rows: r.rows }));
  assert.equal(require('../web/core.js').fileTags(file)[0].area, r.rows[0][i]);
});

test('Mischtyp in Prozent: Anteil gewichtet, übersteht Teilen-Link, 50 wird nicht gespeichert', () => {
  const p = SM.cleanPerson({ name: 'x', type: 'party', type2: 'sights', mix: 40 });
  assert.equal(SM.weightsOf(p).party, Math.round((SM.PRESETS.party.w.party * 0.6 + SM.PRESETS.sights.w.party * 0.4) * 10) / 10);
  assert.equal(SM.weightsOf(p).sights, 0.5);
  const back = SM.shareDecode(SM.shareEncode({ people: [p], fairness: 0.6 }));
  assert.equal(back.people[0].mix, 40);
  assert.equal(SM.cleanPerson({ name: 'x', type: 'party', type2: 'sights', mix: 50 }).mix, undefined);
  assert.equal(SM.cleanPerson({ name: 'x', type: 'party', mix: 40 }).mix, undefined);
});

test('Lärm: Straßen und Gleise drücken Ruhe und Chill-Wertung, Party bleibt', () => {
  const [a] = SM.annotateCentre(SM.scoreAreas([{ ...A(), noise: 101 }], at('chill', 3, { leisure: 'park' }), 800), A(), 800);
  const [b] = SM.annotateCentre(SM.scoreAreas([A()], at('chill', 3, { leisure: 'park' }), 800), A(), 800);
  assert.ok(SM.quietScore(a) < SM.quietScore(b));
  const score = (x, type) => SM.groupScore(x.norm, [{ name: 'p', type }]).total;
  assert.equal(score(a, 'chill'), Math.max(0, score(b, 'chill') - 10));
  assert.equal(score(a, 'party'), score(b, 'party'));
  const rows = SM.breakdown(a.norm, SM.weightsOf({ type: 'chill' }), score(a, 'chill'), { type: 'chill' });
  assert.equal(rows.reduce((x, y) => x + y.pts, 0), score(a, 'chill'));
});

test('Zusatzdaten: Lärm je Viertel aus Straßen- und Gleisstücken', async () => {
  const D = await import('../scripts/city-data.mjs');
  const fields = ['lat', 'lon', 'place', 'name', 'leisure'];
  const rows = [[41.4, 2.16, 'suburb', 'Laut', ''], [41.45, 2.16, 'suburb', 'Still', '']];
  const road = { tags: { highway: 'primary' }, geometry: [{ lat: 41.4, lon: 2.15 }, { lat: 41.4, lon: 2.17 }] };
  const r = D.applyEnrichment(fields, rows, [road]);
  const i = r.fields.indexOf('noise');
  assert.ok(r.rows[0][i] > 30);
  assert.equal(r.rows[1][i], 1);
});

test('Öffnungszeiten: bis 2 Uhr zählt als spät, und späte Bars zählen mehr', async () => {
  const D = await import('../scripts/city-data.mjs');
  for (const s of ['24/7', 'Mo-Su 18:00-02:00', 'Fr,Sa 20:00-05:00', '18:00-26:00', 'Mo-Th 17:00-00:00; Fr-Sa 17:00-03:00', '00:00-24:00']) assert.ok(D.opensLate(s), s);
  for (const s of ['', 'Mo-Su 10:00-22:00', '18:00-01:00', '06:00-09:00', '12:00-00:00', '18:00+']) assert.ok(!D.opensLate(s), s);
  const sum = tags => SM.scoreAreas([A()], at('party', 1, tags), 800)[0].sums.party;
  assert.equal(sum({ late: 1 }), 1.5 * sum({}));
  const r = D.applyEnrichment(['lat', 'lon', 'place', 'name', 'amenity'], [[41.4, 2.16, '', 'B', 'bar']], [{ lat: 41.4, lon: 2.16, tags: { amenity: 'bar', opening_hours: '18:00-03:00' } }]);
  assert.equal(r.rows[0][r.fields.indexOf('late')], 1);
});

test('Bekanntheit: bekannte Sehenswürdigkeiten zählen mehr; Sitelinks kommen nur an die passenden Zeilen', async () => {
  const sum = tags => SM.scoreAreas([A()], at('sights', 1, tags), 800)[0].sums.sights;
  assert.equal(sum({ wikidata: 1 }), 1.25 * sum({}));
  assert.equal(sum({ wikidata: 1, fame: 100 }), 3 * sum({}));
  const D = await import('../scripts/city-data.mjs');
  const fields = ['lat', 'lon', 'place', 'name', 'tourism', 'amenity', 'wikidata'];
  const rows = [[41.4, 2.16, '', 'Dom', 'attraction', '', 'Q1'], [41.4, 2.17, '', 'Café', '', 'cafe', 'Q2']];
  assert.deepEqual(D.fameIds(fields, rows), ['Q1']);
  const r = D.applyEnrichment(fields, rows, [], D.sitelinkCounts({ entities: { Q1: { sitelinks: { dewiki: {}, enwiki: {} } } } }));
  assert.equal(r.rows[0][r.fields.indexOf('fame')], 2);
});

test('Küstenstadt: Strand zählt dreifach und auch etwas weiter weg', async () => {
  const beach = (lat) => [{ lat, lon: 2.16, cat: 'chill', tags: { natural: 'beach' } }];
  const sum = (area, lat) => SM.scoreAreas([area], beach(lat), 800)[0].sums.chill;
  assert.ok(sum({ ...A(), coast: 1 }, 41.4003) > 2.9 * sum(A(), 41.4003));
  assert.equal(sum(A(), 41.41), 0); // ~1100 m, außerhalb des Umkreises
  assert.ok(sum({ ...A(), coast: 1 }, 41.41) > 0);
  const D = await import('../scripts/city-data.mjs');
  const r = D.applyEnrichment(['lat', 'lon', 'place', 'name'], [[41.4, 2.16, 'suburb', 'V']], [{ center: { lat: 41.39, lon: 2.2 }, tags: { natural: 'coastline' } }]);
  assert.equal(r.rows[0][r.fields.indexOf('coast')], 1);
});
