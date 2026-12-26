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

test('R7-628 Sonntagsankunft: je Land, unbekannt = allgemeiner Hinweis, werktags nichts', () => {
  const su = c => SM.sundayNote('2026-11-15', SM.cityCountry(c));
  assert.match(su('Wien'), /fast alle Läden zu/);
  assert.match(su('Paris'), /viele Läden zu/);
  assert.equal(su('Rom'), '');
  assert.match(su('Kairo'), /In manchen Ländern/);
  assert.equal(SM.sundayNote('2026-11-16', 'de'), '');
});
