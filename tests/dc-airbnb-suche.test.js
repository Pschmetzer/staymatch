// IDEEN 618: check-airbnb-live misst price_max an einer gespeicherten Suchseite (selbst gebaute Testdaten, ohne Netz).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { hasDom } = require('./helpers/app-dom');
const { statePage } = require('./helpers/dom');

const card = (i, price) => `<div data-testid="card-container"><a href="/rooms/${100 + i}">x</a>
<div data-testid="listing-card-title">Wohnung in Gràcia</div><div data-testid="price-availability-row">${price} € pro Nacht</div></div>`;
const run = (query, prices, html = prices.map((p, i) => card(i, p)).join('')) => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'suche-')), 'search.html');
  fs.writeFileSync(f, html);
  return spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'check-airbnb-live.mjs'), f, '--url', `https://www.airbnb.de/s/Barcelona/homes?${query}`], { encoding: 'utf8' }).stdout;
};
const stay = 'checkin=2027-03-01&checkout=2027-03-05';

test('price_max: je Nacht, für den Aufenthalt oder unklar', { skip: !hasDom && 'jsdom fehlt' }, () => {
  assert.match(run(`${stay}&price_max=100`, [80, 90, 95, 99, 100]), /→ pro Nacht/);
  assert.match(run(`${stay}&price_max=400`, [60, 70, 80, 90, 100]), /→ für den ganzen Aufenthalt/);
  assert.match(run(`${stay}&price_max=100`, [80, 200, 300, 400, 500]), /→ unklar/);
  assert.doesNotMatch(run(stay, [80, 90]), /price_max/);
});

test('Kartenausschnitt: Treffer darin oder auf der ganzen Stadt', { skip: !hasDom && 'jsdom fehlt' }, () => {
  const box = 'search_by_map=true&ne_lat=41.41&ne_lng=2.17&sw_lat=41.39&sw_lng=2.15';
  const page = lat => statePage(lat.map((l, i) => ({ id: String(100 + i), price: 100, lat: l, lon: 2.16 })));
  assert.match(run(box, [], page([41.4, 41.4, 41.401, 41.402, 41.4])), /5\/5 Treffer darin → Ausschnitt wirkt/);
  assert.match(run(box, [], page([41.4, 41.45, 41.46, 41.47, 41.48])), /1\/5 Treffer darin → Airbnb zeigt mehr/);
});

test('IDEEN 616: die vier Test-IDs werden einzeln gemeldet', { skip: !hasDom && 'jsdom fehlt' }, () => {
  assert.match(run('', [80, 90]), /Test-IDs: ✓ card-container \(2\), ✓ listing-card-title \(2\), ✗ listing-card-name \(0\), ✓ price-availability-row \(2\)/);
});
