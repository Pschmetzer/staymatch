// R5-153: Vorab-Daten nach der Verwaltungsgrenze filtern (Paris, Barcelona)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const p = (lat, lon) => ({ lat, lon });
const way = (...g) => ({ type: 'way', role: 'outer', geometry: g });
// Quadrat 50,00–50,02 / 10,00–10,02, aus zwei Linien
const square = [way(p(50, 10), p(50, 10.02), p(50.02, 10.02)), way(p(50.02, 10.02), p(50.02, 10), p(50, 10))];
const rel = (members, level = '8') => ({ type: 'relation', tags: { admin_level: level }, members });

test('Grenze: innen und außen, die Gemeinde geht vor, offene Grenze wirft', async () => {
  const D = await import('../scripts/city-data.mjs');
  const segs = D.boundarySegments([rel([], '6'), rel(square)]);
  assert.equal(D.insideBoundary(segs, 50.01, 10.01), true);
  assert.equal(D.insideBoundary(segs, 50.01, 10.03), false);
  assert.throws(() => D.boundarySegments([rel([square[0]])]), /nicht geschlossen/);
  assert.throws(() => D.boundarySegments([rel([way(p(50, 10), null)])]), /unvollständig/);
  assert.throws(() => D.boundarySegments([]), /nicht gefunden/);
});

test('Grenze: Viertel nur innen, Orte bis 1 km davor bleiben', async () => {
  const D = await import('../scripts/city-data.mjs');
  const fields = ['lat', 'lon', 'place', 'name', 'amenity'];
  const rows = [
    [50.01, 10.01, 'suburb', 'Innen', ''],
    [50.01, 10.025, 'suburb', 'Vorort', ''], // ~360 m davor
    [50.01, 10.025, '', 'Café am Rand', 'cafe'],
    [50.01, 10.08, '', 'Café weit draußen', 'cafe'], // ~4 km
  ];
  const r = D.clipToBoundary(fields, rows, D.boundarySegments([rel(square)]));
  assert.deepEqual(r.rows.map(x => [x[2], x[3]]), [['suburb', 'Innen'], ['', 'Vorort'], ['', 'Café am Rand']]);
  assert.equal(r.clipped, 1);
  assert.equal(rows[1][2], 'suburb', 'Eingabe bleibt unverändert');

  const meta = { t: 1, city: 'X', center: [50.01, 10.01], bbox: [49.9, 9.9, 50.1, 10.1], boundary: 'Q1', clip: D.boundarySegments([rel(square)]) };
  const { data, stats } = D.buildCity(meta, fields, rows);
  assert.equal(data.boundary, 'Q1');
  assert.equal(stats.clipped, 1);
  assert.deepEqual(data.rows.map(x => x[3]), ['Innen', 'Café am Rand'], 'leere Zeile des Vororts fällt weg');
});

test('Nachtlauf: eine noch ungefilterte Stadt aus boundaries.json ist sofort fällig', async () => {
  const { stampOf, pickCities } = await import('../scripts/nightly-cities.mjs');
  const now = 1000 * 864e5;
  assert.equal(stampOf({ t: now }, 'Q90'), 0);
  assert.equal(stampOf({ t: now, boundary: 'Q90' }, 'Q90'), now);
  assert.equal(stampOf({ t: now }, undefined), now);
  assert.deepEqual(pickCities([{ key: 'paris', t: stampOf({ t: now }, 'Q90') }], [], now), ['paris']);
});

test('boundaries.json: nur Städte aus cities.json, gültige Wikidata-Nummern', async () => {
  const D = await import('../scripts/city-data.mjs');
  const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'scripts', f), 'utf8'));
  const list = read('cities.json');
  for (const [key, qid] of Object.entries(read('boundaries.json'))) {
    assert.ok(list[key], key);
    assert.match(D.boundaryQuery(qid), new RegExp(`"wikidata"="${qid}"`));
  }
  assert.throws(() => D.boundaryQuery('Q1"];node'), /keine Wikidata-Nummer/);
});
