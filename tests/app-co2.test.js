// Anreise im CO₂-Vergleich (IDEEN 506): Rechnung und Feld unter den Ergebnissen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web, search, until } = require('./helpers/app-dom');
const { compare } = require('../web/app-co2.js');
const dom = { skip: !hasDom && 'jsdom fehlt' };

test('Vergleich: hin und zurück je Person, Auto teilt sich auf', () => {
  const kg = n => Object.fromEntries(compare(500, n).map(x => [x.mode, x.kg]));
  assert.deepEqual(kg(1), { rail: 33, coach: 39, car: 298, plane: 290 }); // z. B. Zug: 2 × 625 km × 26 g
  assert.equal(kg(4).car, 75);
  assert.equal(compare(500, 7).find(x => x.mode === 'car').cars, 2);
  assert.equal(compare(500, 0)[0].mode, 'rail');
});

test('Feld erscheint mit Ergebnissen und rechnet ab dem gefundenen Abfahrtsort', dom, async () => {
  const w = bootApp({ fetch: async u => u.includes('nominatim') ? { ok: true, status: 200, json: async () => [{ lat: '53.55', lon: '10.0', name: 'Hamburg', display_name: 'Hamburg, Deutschland' }] } : undefined });
  w.eval(fs.readFileSync(path.join(web, 'app-co2.js'), 'utf8'));
  const $ = id => w.document.getElementById(id);
  assert.equal($('co2Box').hidden, true);
  await search(w, 'Rom');
  await until(() => !$('co2Box').hidden);
  assert.equal(w.requests.filter(u => u.includes('nominatim')).length, 0); // Netz erst nach Klick
  $('co2From').value = 'Hamburg';
  $('co2Go').click();
  await until(() => $('co2Out').querySelector('table'));
  assert.match($('co2Msg').textContent, /Ab Hamburg: 1\d{3} km/);
  assert.equal($('co2Out').querySelectorAll('tbody tr').length, 4);
  assert.deepEqual(w.errors, []);
});
