// Überraschungs-Modus (IDEEN 318): App wählt aus den Vorab-Städten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, hasDom, web } = require('./helpers/app-dom');
const { tierFor, pick } = require('../web/app-ueberraschung.js');

test('Budget wählt die Preislage', () => {
  assert.deepEqual([0, NaN, 25, 60, 200].map(tierFor), [3, 3, 1, 2, 3]);
});

test('Auswahl unter den besten drei, nicht zweimal dieselbe', () => {
  const r = ['a', 'b', 'c', 'd'].map(id => ({ id }));
  assert.equal(pick(r, '', () => 0).id, 'a');
  assert.equal(pick(r, 'a', () => 0).id, 'b');
  assert.equal(pick(r, '', () => 0.999).id, 'c');
  assert.equal(pick([{ id: 'a', empty: true }], ''), null);
});

test('Knopf setzt Stadt und Stimmung und startet die Suche', { skip: !hasDom && 'jsdom fehlt', timeout: 60000 }, async () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Lena', type: 'chill' }] } }), $ = id => w.document.getElementById(id);
  for (const f of ['vergleich.js', 'app-ueberraschung.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  let runs = 0; w.SMApp.run = () => { runs++; };
  $('surpriseVibe').value = 'party';
  $('surpriseGo').click();
  await until(() => runs === 1, 50000);
  assert.ok($('city').value.length > 2);
  assert.match($('surpriseOut').textContent, /Es wird/);
  assert.equal(w.SMApp.people()[0].type, 'party');
  assert.deepEqual(w.errors, []);
});
