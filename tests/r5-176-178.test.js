// R5-176 bis R5-178: Endpreis von der Detailseite, neue Hinweiskategorien, Rückblick nach der Reise.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
require('../extension/parse.js');
require('../extension/import.js');
const P = globalThis.StayMatchParse, Imp = globalThis.StayMatchImport;
test.after(D.closeAll);

test('R5-176: Gesamtbetrag in eigener Zeile wird gelesen, Zwischensummen nicht verwechselt', () => {
  const b = P.bookPrice('120 € Nacht\n5 Nächte x 120 €\n600 €\nReinigung\n40 €\nGesamtbetrag\n702 €');
  assert.equal(b.night, 120); assert.equal(b.total, 702);
  assert.equal(P.bookPrice('Total before taxes\n$640').total, 640);
  assert.equal(P.bookPrice('Gesamtbewertung 4,9\nReinigung\n40 €').total, null);
});

test('R5-176: Endpreis fehlt im Teilen-Export', () => {
  const out = Imp.sanitizeListings({ a: { id: '1', endPrice: { total: 702, checkin: '2026-05-01' } } });
  assert.equal(out.a.endPrice, undefined);
});

test('R5-176: Suche zeigt den gespeicherten Endpreis nur für dieselben Daten, sonst den Prüfhinweis', { skip }, async () => {
  const end = { total: 702, currency: '€', checkin: '2026-05-01', checkout: '2026-05-05' };
  const chrome = chromeMock({ 'l:111': { id: '111', endPrice: end }, 'l:222': { id: '222', endPrice: { ...end, checkin: '2026-07-01' } } });
  const cards = [{ id: '111', price: 100, night: true, rating: '4.9', count: 200 }, { id: '222', price: 100, night: true, rating: '4.8', count: 100 }];
  const { doc } = makePage({ body: searchBody(cards, false), chrome });
  const box = await until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
  const items = [...box.querySelectorAll('.item')];
  const of = id => items.find(i => i.querySelector('a.name').textContent.startsWith('Titel ' + id)).textContent;
  assert.match(of('111'), /Endpreis laut Detailseite: 702 €/);
  assert.match(of('222'), /Endpreis auf Detailseite prüfen/);
});
