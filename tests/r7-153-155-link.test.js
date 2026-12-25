// R7-153 und R7-155: ?c= und Teilen-Link geben die eigenen Eingaben wieder frei
const test = require('node:test');
const assert = require('node:assert');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const { dom, bootApp, until } = require('./helpers/app-dom.js');

test('R7-153: andere Stadt im Feld nimmt ?c= aus der Adresse', dom, () => {
  const w = bootApp({ url: 'http://localhost/app?c=Lissabon' });
  const $ = id => w.document.getElementById(id);
  assert.equal(w.location.search, '?c=Lissabon', 'Lesezeichen bleibt, solange die Stadt passt');
  $('budget').value = '900'; $('budget').dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(w.location.search, '?c=Lissabon');
  $('city').value = 'Rom'; $('city').dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(w.location.search, '');
});
