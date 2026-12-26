// Viertel-Wettbewerb (IDEEN 319): Tippen, Link, Auflösen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, hasDom, web } = require('./helpers/app-dom');
const T = require('../web/app-tipp.js');

test('Link wird geprüft: Unbekanntes und Kaputtes fällt weg', () => {
  const g = { g: 'abcd1234', c: 'Wien', q: 'wien', o: ['A', 'B'], t: { Lena: 1, Tom: 9, '': 0 } };
  assert.deepEqual(T.decode('#g=' + T.encode(g)).t, { Lena: 1 });
  for (const bad of ['#g=%', '#g=' + T.encode({ ...g, o: ['A'] }), '#t=abc', '#g=' + 'a'.repeat(9000)]) assert.equal(T.decode(bad), null);
});

test('Zusammenführen: eigener Tipp bleibt, Treffer werden genannt', () => {
  const a = { o: ['A', 'B'], t: { Ich: 0 } }, b = { o: ['A', 'B'], t: { Ich: 1, Lena: 1 } };
  const m = T.merge(a, b, 'Ich');
  assert.deepEqual(m.t, { Ich: 0, Lena: 1 });
  assert.deepEqual(T.winners(m, 'B'), ['Lena']);
});

test('in der App: starten, tippen, auflösen', { skip: !hasDom && 'jsdom fehlt', timeout: 60000 }, async () => {
  const w = bootApp(), $ = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(web, 'app-tipp.js'), 'utf8'));
  await search(w, 'Wien');
  $('tippStart').click();
  const first = w.SMApp.view().byTotal[0].name, chips = [...w.document.querySelectorAll('#tipp .chip')];
  assert.ok(chips.length >= 2);
  $('tippName').value = 'Lena';
  chips.find(c => c.textContent === first).click();
  $('tippReveal').click();
  assert.match($('tipp').textContent, /Richtig getippt: Lena/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_game')).t.Lena >= 0, true);
  assert.deepEqual(w.errors, []);
});
