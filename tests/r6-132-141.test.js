// R6-132 bis R6-141: Vergleich, Passt-Wert als Wort, Bewertungstexte, Speicher, Erweiterungsupdate, Notiz, Fehlseiten.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const { makePage, chromeMock, searchBody, shadow, until, sleep } = D;
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

test('R6-132: Vergleich nennt die Luxus-Trefferwörter, ohne Luxus keine Zeile', () => {
  const rows = l => Object.fromEntries(R.compareRows(R.rankListings(l, { people: 2, nights: 4 }), { people: 2 }).map(r => [r.label, r]));
  const lux = rows([{ id: '1', title: 'Penthouse mit Dachterrasse', totalPrice: 200 }, { id: '2', title: 'Wohnung', totalPrice: 100 }]);
  assert.ok(lux.Luxus, 'Zeile fehlt');
  assert.ok(lux.Luxus.cells.some(c => /Penthouse/.test(c) && /Dachterrasse/.test(c)));
  assert.ok(lux.Luxus.cells.includes('–'));
  assert.equal(rows([{ id: '2', title: 'Wohnung', totalPrice: 100 }]).Luxus, undefined);
});

test('R6-133: Passt-Wert steht als Wort im Panel und im Vergleich', { skip }, async () => {
  assert.deepEqual([80, 75, 74, 55, 54].map(R.scoreWord), ['Gut', 'Gut', 'Mittel', 'Mittel', 'Schwach']);
  const { doc } = makePage({ body: searchBody(), chrome: chromeMock() });
  const box = await until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
  for (const el of box.querySelectorAll('.score')) {
    const [n, word] = el.textContent.split(' · ');
    assert.equal(word, R.scoreWord(+n));
  }
  assert.ok(box.querySelector('.score'));
});
