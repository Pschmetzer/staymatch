// I-327: Offline-Karte des Viertels als eigenständige SVG-Datei (ohne Kacheln, ohne Netz)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, hasDom, web } = require('./helpers/app-dom.js');
require('../web/scoring.js');
const I = require('../web/insights.js');

const area = { name: 'Gràcia', lat: 41.4, lon: 2.15 };
const opt = { r: 800, title: 'Gràcia <Test>', sub: 's', note: 'n', north: 'N', center: 'M', groups: [['food', 'Essen', 2], ['transit', 'ÖPNV', 6]] };
const poi = (cat, name, dLat = 0.001) => ({ cat, name, lat: area.lat + dLat, lon: area.lon, tags: {} });

test('offlineMap: nummeriert benannte Orte, begrenzt je Gruppe, maskiert Text, nur im Umkreis', () => {
  const svg = I.offlineMap(area, [poi('food', 'A & B'), poi('food', 'A & B', 0.0012), poi('food', 'C', 0.002), poi('food', 'D', 0.003), poi('food', ''), poi('food', 'Weit', 0.05), poi('transit', 'x'.repeat(60))], opt);
  assert.ok(svg.includes('1. A &amp; B (110 m)') && svg.includes('2. C ('));
  assert.ok(!svg.includes('D (') && !svg.includes('Weit'), 'Höchstzahl und Umkreis');
  assert.ok(svg.includes('Gràcia &lt;Test&gt;') && svg.includes('x'.repeat(31) + '…'));
  assert.ok(svg.includes('OpenStreetMap') && !/href=|tile\.openstreetmap/.test(svg), 'keine Fremdverweise');
  assert.ok(svg.includes('prefers-color-scheme:dark'));
});

test('offlineMap ohne Orte: Karte bleibt gültig, ohne Legende', () => {
  const svg = I.offlineMap(area, [], opt);
  assert.ok(svg.includes('</svg>') && !svg.includes('class="h">Essen') && !/NaN|undefined/.test(svg));
});

test('App: jede Ergebniskarte hat den Knopf mit eigenem Namen und speichert eine SVG-Datei', { skip: !hasDom }, async () => {
  const w = bootApp();
  for (const f of ['app-extra.js', 'gruppe.js', 'insights.js', 'app-more.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  await search(w, 'Barcelona');
  const buttons = [...w.document.querySelectorAll('#results article button[data-offmap]')];
  assert.ok(buttons.length >= 3 && buttons.every(b => b.getAttribute('aria-label').startsWith('Offline-Karte von ')));
  let blob = null, name = '';
  w.URL.createObjectURL = b => { blob = b; return 'blob:x'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { name = this.download; };
  buttons[0].click();
  assert.match(name, /^staymatch-.+\.svg$/);
  assert.equal(blob.type, 'image/svg+xml');
});
