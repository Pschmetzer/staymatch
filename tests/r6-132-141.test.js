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

test('R6-134: kein Export enthält fremde Bewertungstexte, der Import übernimmt keine', () => {
  require('../extension/i18n.js'); require('../extension/strings.js'); require('../extension/import.js');
  const I = globalThis.StayMatchImport;
  const l = { 1: { id: '1', title: 'Loft', note: 'meine', reviewTexts: ['Anna, Mai 2026: toll'] } };
  for (const out of [I.dropReviews(l), I.sanitizeListings(l)]) assert.ok(!JSON.stringify(out).includes('Anna'));
  assert.equal(I.dropReviews(l)['1'].note, 'meine');
  const r = I.parseImport(JSON.stringify({ format: I.FORMAT, version: 1, listings: l }));
  assert.equal(r.entries[0].reviewTexts, undefined);
  // beide Export-Stellen benutzen die Funktion
  const fs = require('node:fs'), path = require('node:path');
  for (const f of ['popup.js', 'options.js']) assert.match(fs.readFileSync(path.join(D.EXT, f), 'utf8'), /withPrivate \? I\.dropReviews\(listings\)/);
});
