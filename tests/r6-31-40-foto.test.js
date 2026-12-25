// R6-31 bis R6-38: Foto-Karten im Panel. Synthetische Suchseite (jsdom), kein echtes Airbnb.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);
const TRIP = { savedAt: 1, city: 'Barcelona', people: ['a', 'b', 'c', 'd'], nights: 4, budget: 2400, checkin: '2026-05-01', areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 82, min: 70, minName: 'Lena' }] };

async function panel(store = {}, cards) {
  const chrome = chromeMock({ trip: TRIP, ...store });
  const page = makePage({ body: searchBody(cards), chrome });
  await until(() => shadow(page.doc, 'sm-search')?.querySelector('.item.hotel'));
  return { ...page, chrome, root: () => shadow(page.doc, 'sm-search') };
}

test('R6-31: „Fotos im Panel“ aus lädt keine Bilder, Vergleich inklusive; Standard an', { skip }, async () => {
  const on = await panel();
  assert.ok(on.root().querySelectorAll('.item.hotel img').length > 0);
  const off = await panel({ settings: { panelPhotos: false } });
  assert.equal(off.root().querySelectorAll('img').length, 0);
  assert.ok(off.root().querySelector('.item.hotel .fallback'));
  [...off.root().querySelectorAll('button')].find(b => b.textContent.includes('Vergleich')).click();
  assert.ok(off.root().querySelector('table'));
  assert.equal(off.root().querySelectorAll('img').length, 0);
});

test('R6-33: Note in Worten (4,8 / 4,6 / 4,3), darunter ohne Wort', { skip }, async () => {
  for (const [rating, word] of [['4.8', 'Hervorragend'], ['4.6', 'Sehr gut'], ['4.3', 'Gut'], ['4.29', null]]) {
    const { root } = await panel({}, [{ id: '111', price: 600, rating, count: 90, beds: 5 }]);
    assert.equal(root().querySelector('.stars .word')?.textContent ?? null, word, rating);
  }
});
