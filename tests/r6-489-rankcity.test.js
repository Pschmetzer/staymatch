// R6-489: rankCity() aus scripts/build-city-pages.mjs mit kleinen, erfundenen Daten
const test = require('node:test');
const assert = require('node:assert/strict');

const M = 1 / 111320; // ein Meter in Grad Breite
const LAT = 50, LON = 10; // Zentrum der erfundenen Stadt
const load = () => import('../scripts/build-city-pages.mjs').then(m => m.rankCity);

// Viertel `north` Meter nördlich vom Zentrum, rundherum `bars` Bars und `cafes` Cafés mit eigenen Namen
function district(name, north, { bars = 0, cafes = 0 } = {}) {
  const lat = LAT + north * M;
  const poi = (amenity, i, off) => [lat + (off + i * 10) * M, LON, `${name} ${amenity} ${i}`, '', amenity];
  return [[lat, LON, name, 'suburb', ''],
    ...Array.from({ length: bars }, (_, i) => poi('bar', i, 20)),
    ...Array.from({ length: cafes }, (_, i) => poi('cafe', i, -200))];
}
const city = (...rows) => ({ city: 'Teststadt', bbox: [LAT - 0.2, LON - 0.2, LAT + 0.2, LON + 0.2], center: [LAT, LON], fields: ['lat', 'lon', 'name', 'place', 'amenity'], rows: rows.flat() });
const names = list => list.map(x => x.a.name);

test('rankCity: nach Punkten absteigend sortiert', async () => {
  const rankCity = await load();
  const r = rankCity(city(district('Alt', 0, { bars: 3, cafes: 9 }), district('Bunt', 2000, { bars: 12 })));
  assert.deepEqual(names(r.top.party), ['Bunt', 'Alt']);
  assert.ok(r.top.party[0].s > r.top.party[1].s);
  assert.equal(r.areas, 2);
  assert.equal(r.eligible, 2);
});

test('rankCity: bei Gleichstand entscheidet der Name (deutsche Sortierung), nicht die Reihenfolge der Daten', async () => {
  const rankCity = await load();
  const same = { bars: 6, cafes: 6 };
  const r = rankCity(city(district('Zoll', 0, same), district('Bach', 2000, same), district('Äcker', 4000, same)));
  for (const list of Object.values(r.top)) {
    assert.equal(new Set(list.map(x => x.s)).size, 1, 'alle gleich bewertet');
    assert.deepEqual(names(list), ['Äcker', 'Bach', 'Zoll']);
  }
});

test('rankCity: Umkreis ist fest 800 m, nicht 1200 m', async () => {
  const rankCity = await load();
  const rows = district('Kern', 0, { cafes: 10 });
  const bar = (name, m) => [LAT + m * M, LON, name, '', 'bar'];
  const r = rankCity(city(rows, [bar('nah', 750), bar('fern', 1000)]));
  assert.equal(r.radius, 800);
  assert.equal(r.top.party[0].a.counts.party, 1);
});

test('rankCity: derselbe Ort doppelt erfasst zählt einmal', async () => {
  const rankCity = await load();
  const rows = district('Kern', 0, { bars: 10 });
  const r = rankCity(city(rows, [rows[1], rows[2]]));
  assert.equal(r.pois, 10);
  assert.equal(r.top.party[0].a.counts.party, 10);
});

test('rankCity: keine zwei Empfehlungen unter 1200 m, nichts weiter als 6 km vom Zentrum, genug Orte je nach Stadtgröße (I-644)', async () => {
  const rankCity = await load();
  const r = rankCity(city(district('Erst', 0, { bars: 14 }), district('Nachbar', 1100, { bars: 11 }),
    district('Weit', 7000, { bars: 14 }), district('Leer', 3000, { bars: 4 }), district('Zweit', 4500, { bars: 10 })));
  assert.deepEqual(names(r.top.party), ['Erst', 'Zweit']);
  assert.equal(r.areas, 5);
});
