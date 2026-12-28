// Tippfehler bei Vorab-Städten („Barcelno“ → „Barcelona?“)
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, until, search, hasDom } = require('./helpers/app-dom.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const names = Object.keys(require('../web/data/index.json'));

test('suggestCity: Vertauscher, fehlende Buchstaben, keine Vorschläge bei Exakt, kurz oder fern', () => {
  for (const [typed, want] of [['Barcelno', 'Barcelona'], ['Barzelona', 'Barcelona'], ['Amsterdm, Niederlande', 'Amsterdam'], ['Zürch', 'Zürich'], ['Wein', 'Wien'], ['Lisbn', 'Lisbon']])
    assert.equal(SM.suggestCity(typed, names), want, typed);
  for (const typed of ['Barcelona', 'Brüssel', 'Rmo', 'Hamburg', 'Mailand', ''])
    assert.equal(SM.suggestCity(typed, names), null, typed);
});

const place = name => ({ lat: '44.8', lon: '10.3', boundingbox: ['44.7', '44.9', '10.2', '10.4'], name, display_name: name + ', Italien', addresstype: 'city', type: 'city', class: 'place', importance: 0.7 });
const boot = results => bootApp({ fetch: async u => u.includes('nominatim') ? { ok: true, status: 200, json: async () => results }
  : u.includes('overpass') ? { ok: false, status: 400, text: async () => '' } : undefined });
const dom = { skip: !hasDom && 'jsdom fehlt' };

test('App: unbekannter Tippfehler bietet die Vorab-Stadt an und sucht sie auf Klick', dom, async () => {
  const w = boot([]), $ = id => w.document.getElementById(id);
  await search(w, 'Barcelno');
  const buttons = [...$('choices').querySelectorAll('button')];
  assert.deepEqual(buttons.map(b => b.textContent), ['Meintest du „Barcelona“?']);
  buttons[0].click();
  await until(() => $('results').querySelector('article'));
  assert.equal($('city').value, 'Barcelona');
  w.close();
});

test('App: ein echter Ort mit ähnlichem Namen wird nicht nachgefragt (Parma neben Palma)', dom, async () => {
  const w = boot([place('Parma')]), $ = id => w.document.getElementById(id);
  await search(w, 'Parma');
  assert.equal($('choices').hidden, true);
  w.close();
});

test('App: anders lautender Treffer lässt beides wählen', dom, async () => {
  const w = boot([place('Barcelno Superiore')]), $ = id => w.document.getElementById(id);
  await search(w, 'Barcelno');
  assert.deepEqual([...$('choices').querySelectorAll('button')].map(b => b.textContent), ['Meintest du „Barcelona“?', 'Nein, „Barcelno“ suchen']);
  w.close();
});
