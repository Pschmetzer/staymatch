// R5-180: Zahlenformate je Sprache: Preise aus der Airbnb-Seite und Ausgabe in der Oberfläche.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
const I = require('../extension/i18n.js'), P = globalThis.StayMatchParse;

const PRICES = [
  ['de-DE', '1.234,56 €', 1234.56], ['de-CH', 'CHF 1’234', 1234], ['en-GB', '£1,234.56', 1234.56], ['en-US', '$1,234', 1234],
  ['fr-FR', '1 234,56 €', 1234.56], ['es-ES', '1.234 €', 1234], ['it-IT', '1.234,50 €', 1234.5], ['nl-NL', '€ 1.234', 1234],
  ['pl-PL', '1 234 zł', 1234], ['cs-CZ', '1 234 Kč', 1234], ['sv-SE', '1 234 SEK', 1234], ['pt-BR', 'R$ 1.234', 1234], ['en-IN', '₹1,23,456', 123456],
];

test('Preise werden in jedem Zahlenformat gleich gelesen', () => {
  for (const [locale, text, want] of PRICES) assert.equal(P.num(text), want, `${locale}: ${text}`);
});

test('Oberfläche: Dezimalzeichen und Tausender folgen der Sprache', () => {
  try {
    I.setLang('de');
    assert.equal(I.dec('4.9'), '4,9');
    assert.equal(I.num(1234.5), '1.234,5');
    I.setLang('en');
    assert.equal(I.dec('4.9'), '4.9');
    assert.equal(I.num(1234.5), '1,234.5');
  } finally { I.setLang('auto'); }
});
