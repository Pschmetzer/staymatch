// R6-31 bis R6-38: Foto-Karten im Panel. Synthetische Suchseite (jsdom), kein echtes Airbnb.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);
const TRIP = { savedAt: 1, city: 'Barcelona', people: ['a', 'b', 'c', 'd'], nights: 4, budget: 2400, checkin: '2026-05-01', areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 82, min: 70, minName: 'Lena' }] };

async function panel(store = {}, cards, url) {
  const chrome = chromeMock({ trip: TRIP, ...store });
  const page = makePage({ body: searchBody(cards), chrome, ...(url ? { url } : {}) });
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

test('R6-34: Preis pro Nacht groß, darunter „pro Nacht · … gesamt“; ohne Nächte steht der Gesamtpreis groß', { skip }, async () => {
  const { root } = await panel({}, [{ id: '111', price: 600, rating: '4.9', count: 90, beds: 5 }]);
  const price = root().querySelector('.item.hotel .price');
  assert.match(price.querySelector('b').textContent, /^150\s€$/);
  assert.match(price.querySelector('.muted').textContent, /^pro Nacht · 600\s€ gesamt · \d+\s€ p\. P\.\/Nacht$/);
  const { root: r2 } = await panel({ trip: null }, [{ id: '111', price: 600, rating: '4.9', count: 90, beds: 5 }], 'https://www.airbnb.de/s/Barcelona/homes?adults=4');
  const p2 = r2().querySelector('.item.hotel .price');
  assert.match(p2.querySelector('b').textContent, /^600\s€$/);
  assert.match(p2.querySelector('.muted').textContent, /^gesamt/);
});

test('R6-35: höchstens 3 Zeilen sichtbar, der Rest aufklappbar mit Zahl; offen bleibt beim Neuaufbau', { skip }, async () => {
  const { root } = await panel();
  for (const card of root().querySelectorAll('.item.hotel')) {
    assert.ok(card.querySelectorAll(':scope > ul > li').length <= 3);
    assert.match(card.querySelector('details.more summary').textContent, /^(Mehr \(\d+(, Warnungen: \d+)?\)|Zusammensetzung)$/);
  }
  const d = root().querySelector('.item.hotel details.more');
  d.open = true; d.dispatchEvent(new d.ownerDocument.defaultView.Event('toggle'));
  [...root().querySelectorAll('button')].find(b => b.textContent.includes('Vergleich')).click();
  [...root().querySelectorAll('button')].find(b => b.textContent.includes('Vergleich')).click();
  assert.equal(root().querySelector('.item.hotel details.more').open, true);
});

test('R6-36: Zusammensetzung als Balken mit role="meter", Namen und Werten', { skip }, async () => {
  const { root } = await panel();
  const meters = [...root().querySelector('.item.hotel').querySelectorAll('[role="meter"]')];
  assert.ok(meters.length >= 3);
  for (const m of meters) {
    assert.ok(m.getAttribute('aria-label'));
    const now = +m.getAttribute('aria-valuenow'), max = +m.getAttribute('aria-valuemax');
    assert.ok(now >= 0 && now <= max && max <= 100);
    assert.match(m.getAttribute('aria-valuetext'), /^\d+ von \d+ Punkten$/);
    assert.match(m.querySelector('.num').textContent, /^\d+\/\d+$/);
  }
});

test('R6-37: Entfernung zum Viertelzentrum, gerundet; ohne Viertel keine Zeile', { skip }, async () => {
  const near = { ...TRIP, areas: [{ ...TRIP.areas[0], lat: 41.4 + 0.0076 }] }; // ≈ 845 m nördlich
  const { root } = await panel({ trip: near });
  assert.equal(root().querySelector('.item.hotel .dist').textContent, '≈ 850 m vom Zentrum von Gràcia');
  const none = await panel({ trip: null });
  assert.equal(none.root().querySelector('.item.hotel .dist'), null);
});

test('R6-38: Plakette Superhost/Gäste-Favorit auf dem Foto, nur wenn vorhanden', { skip }, async () => {
  const { root } = await panel();
  const card = id => [...root().querySelectorAll('.item.hotel')].find(c => c.querySelector('.name').textContent.includes(id));
  assert.equal(card('111').querySelector('.ph .trust').textContent, 'Gäste-Favorit');
  assert.equal(card('222').querySelector('.ph .trust'), null);
});

test('R6-34: ein Monatspreis bleibt „pro Monat“ und wird nicht auf Nächte umgerechnet', { skip }, async () => {
  const body = searchBody([{ id: '111', price: 600, rating: '4.9', count: 90, beds: 5 }], false).replace('600 € Gesamtpreis', '1.800 € pro Monat');
  const chrome = chromeMock({ trip: null });
  const { doc } = makePage({ body, chrome });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  const price = shadow(doc, 'sm-search').querySelector('.item.hotel .price');
  assert.match(price.querySelector('b').textContent, /^1\.?800\s€$/);
  assert.match(price.querySelector('.muted').textContent, /^pro Monat/);
});
