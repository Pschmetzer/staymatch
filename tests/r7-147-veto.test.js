// R7-147: „Nie“ gilt ab einer festen Anzahl im Umkreis, nicht relativ zur lautesten Ecke der Stadt
const test = require('node:test');
const assert = require('node:assert');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const { dom, bootApp } = require('./helpers/app-dom.js');

test('R7-147: die Grenze ist absolut und wächst mit der Fläche', () => {
  const ppl = [{ name: 'A', veto: ['party'] }];
  assert.equal(SM.vetoLimit('party', 800), 15);
  assert.equal(SM.vetoLimit('party', 500), 6);
  assert.equal(SM.vetoLimit('party', 2000), 94);
  // gleiche Kneipendichte, egal wie laut der Rest der Stadt ist
  for (const party of [0.1, 0.9]) {
    assert.equal(SM.vetoes({ party }, ppl, { party: 14 }, null, 800).length, 0);
    assert.equal(SM.vetoes({ party }, ppl, { party: 15 }, null, 800).length, 1);
  }
});

test('R7-147: ⚙️ nennt die Zahl neben „Nie“ und folgt dem Umkreis', dom, () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Du', type: 'chill', veto: ['party'] }] } });
  const $ = id => w.document.getElementById(id);
  $('people').querySelector('.tunebtn').click();
  const chip = () => $('people').querySelector('[data-veto="party"]').textContent;
  assert.match(chip(), /nie \(ab 15\)/);
  $('radius').value = '500'; $('radius').dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.match(chip(), /nie \(ab 6\)/);
});
