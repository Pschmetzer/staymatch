// Backlog R6-1 bis R6-10: Luxus-Erkennung. Läuft mit: node --test tests/r6-luxus.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const lux = (title, extra, ctx) => R.luxuryInfo({ kind: 'Wohnung', title, ...extra }, ctx);

test('R6-1: „Resort“ und „Boutique“ sind schwach, „Myriad“ ist kein Riad', () => {
  assert.equal(lux('Zimmer nahe Resort').state, null);
  assert.equal(lux('Boutique Wohnung').state, null);
  assert.equal(lux('Myriad Lights').state, null);
  assert.equal(lux('Resort mit Pool').state, true);
  assert.equal(lux('Riad in der Medina').state, true);
});

test('R6-2: neue Wörter, mehrdeutige nur zu zweit', () => {
  assert.equal(lux('Chalet ski-in ski-out').state, true);
  for (const w of ['Manor', 'Estate', 'Finca', 'Chef']) {
    assert.equal(lux(`${w} am Wald`).state, null, w);
    assert.equal(lux(`${w} mit Pool`).state, true, w);
  }
  assert.equal(lux('Real estate, Pool').state, null);
  assert.equal(lux('Ski in Zermatt').state, null);
});
