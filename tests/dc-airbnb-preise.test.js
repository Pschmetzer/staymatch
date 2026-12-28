// B12: Preislage je Viertel aus Inside-Airbnb-Daten. Die Zahlen hier sind erfunden, nicht von Inside Airbnb.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { gzipSync } = require('node:zlib');
const { bootApp, search, hasDom, web } = require('./helpers/app-dom');
const script = path.join(__dirname, '../scripts/airbnb-prices.mjs');

test('listings.csv: nur ganze Unterkünfte mit Preis, auch mit Zeilenumbruch und $-Schreibweise', async () => {
  const { listings } = await import(script);
  const csv = 'name,latitude,longitude,room_type,price\n"Zwei\nZeilen, ""A""",41.4,2.1,Entire home/apt,"$1,234.00"\nB,41.4,2.1,Private room,50\nC,41.4,2.1,Entire home/apt,\nD,41.4,2.1,Entire home/apt,90\n';
  assert.deepEqual(listings(csv).map(x => x.price), [1234, 90]);
  assert.throws(() => listings('a,b\n1,2\n'), /fehlen/);
});

test('Drittel je Stadt; zu wenige Inserate oder Viertel ergeben keine Werte', async () => {
  const { areaPrices } = await import(script);
  const areas = [0, 1, 2, 3, 4, 5, 6].map(i => ({ lat: 41 + i * 0.05, lon: 2 }));
  const list = areas.slice(0, 6).flatMap((a, i) => Array.from({ length: 20 }, () => ({ ...a, price: 50 + i * 10 })));
  const rows = areaPrices(areas, list);
  assert.deepEqual(rows.map(r => r[2]), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual(rows[0], [41, 2, 1, 50, 20]);
  assert.deepEqual(areaPrices(areas, list.slice(0, 100)), []);
});

test('Skript schreibt price-data.js aus einer .gz-Datei', async () => {
  const { deserialize } = await import(script);
  const C = require('../shared/core.js');
  const areas = C.fileTags(JSON.parse(fs.readFileSync(path.join(web, 'data/barcelona.json'), 'utf8'))).filter(C.isArea);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-preise-'));
  const csv = 'latitude,longitude,room_type,price\n' + areas.flatMap((a, i) => Array(20).fill(`${a.lat},${a.lon},Entire home/apt,${60 + i}`)).join('\n');
  fs.writeFileSync(path.join(dir, 'l.csv.gz'), gzipSync(csv));
  execFileSync('node', [script, 'barcelona', path.join(dir, 'l.csv.gz'), '--date', '2026-09-01', '--out', path.join(dir, 'p.js')]);
  const city = deserialize(fs.readFileSync(path.join(dir, 'p.js'), 'utf8')).cities.barcelona;
  assert.equal(city.currency, 'EUR');
  assert.ok(city.areas.length > 6);
  fs.rmSync(dir, { recursive: true });
});

test('App: mit Preisen ersetzt die echte Stufe die Schätzung und die Karte nennt Quelle und Stand', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  const load = (w, f) => w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  const w = bootApp({ storage: { sm_people: [{ name: 'Ich', type: 'party' }] } });
  await search(w, 'Rom');
  const first = w.SMApp.view().ranked[0];
  w.StayMatchPrices = { cities: { rom: { date: '2026-09-01', currency: 'EUR', areas: [[first.lat, first.lon, 1, 77, 41]] } } };
  load(w, 'prices.js');
  await search(w, 'Rom');
  const d = w.document, area = w.SMApp.view().ranked.find(a => a.name === first.name);
  assert.equal(area.tier, 1);
  assert.match(d.getElementById('results').textContent, /Preislage € aus echten Preisen: Median 77 EUR .*41 Inserate, Stand 1\.9\.2026.*Inside Airbnb, CC BY 4\.0/);
  assert.equal((d.getElementById('results').textContent.match(/aus echten Preisen/g) || []).length, 1);
  assert.deepEqual(w.errors, []);
});
