// R7-621 bis R7-630: Gastgeber, Wasser, Auto, Sonntag, Lärm.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('R7-622 Leitungswasser: je Land, unbekanntes Land ohne Aussage', () => {
  for (const c of ['Wien', 'Zürich', 'Warschau', 'Rom, Italien', 'Palma']) assert.match(SM.tapWaterNote(SM.cityCountry(c)), /trinkbar/, c);
  assert.equal(SM.tapWaterNote(SM.cityCountry('Kairo')), '');
  assert.equal(SM.tapWaterNote(SM.cityCountry('Paris, Texas')), '');
});
