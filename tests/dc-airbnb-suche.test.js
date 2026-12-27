// IDEEN 618: check-airbnb-live misst price_max an einer gespeicherten Suchseite (selbst gebaute Testdaten, ohne Netz).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { hasDom } = require('./helpers/app-dom');

const card = (i, price) => `<div data-testid="card-container"><a href="/rooms/${100 + i}">x</a>
<div data-testid="listing-card-title">Wohnung in Gràcia</div><div data-testid="price-availability-row">${price} € pro Nacht</div></div>`;
const run = (query, prices) => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'suche-')), 'search.html');
  fs.writeFileSync(f, prices.map((p, i) => card(i, p)).join(''));
  return spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'check-airbnb-live.mjs'), f, '--url', `https://www.airbnb.de/s/Barcelona/homes?${query}`], { encoding: 'utf8' }).stdout;
};
const stay = 'checkin=2027-03-01&checkout=2027-03-05';

test('price_max: je Nacht, für den Aufenthalt oder unklar', { skip: !hasDom && 'jsdom fehlt' }, () => {
  assert.match(run(`${stay}&price_max=100`, [80, 90, 95, 99, 100]), /→ pro Nacht/);
  assert.match(run(`${stay}&price_max=400`, [60, 70, 80, 90, 100]), /→ für den ganzen Aufenthalt/);
  assert.match(run(`${stay}&price_max=100`, [80, 200, 300, 400, 500]), /→ unklar/);
  assert.doesNotMatch(run(stay, [80, 90]), /price_max/);
});
