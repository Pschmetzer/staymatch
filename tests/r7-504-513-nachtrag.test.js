// R7-505/506/508/513: Nachträge zu schon gebauten Punkten. Synthetische Daten.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/extras.js');
const { StayMatchExtras: X } = globalThis;
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

const CARDS = (night, n = 5) => Array.from({ length: n }, (_, i) => ({ id: String(500 + i), price: 100 + i * 20, night, rating: '4.80', count: 60 }));
const panel = async cards => {
  const { doc } = makePage({ body: searchBody(cards, false), chrome: chromeMock({}) });
  return until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
};

test('R7-505 Nachtpreise ohne Gebühren: Hinweis steht sichtbar im Panel, nicht eingeklappt', { skip }, async () => {
  const box = await panel(CARDS(true));
  const hint = box.querySelector('.sm-totalswitch');
  assert.match(hint.textContent, /Gesamtpreis anzeigen/);
  assert.equal(hint.closest('details'), null);
  assert.equal(box.textContent.split('Gesamtpreis anzeigen').length, 2);
  assert.equal((await panel(CARDS(false))).querySelector('.sm-totalswitch'), null);
});
