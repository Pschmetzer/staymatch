// R5-169 bis R5-175: Plugin-Punkte (jsdom, selbst gebaute Seiten, kein echtes Airbnb).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, DEFAULT, shadow, until, sleep } = D;
test.after(D.closeAll);

const cardOf = (doc, id) => doc.querySelector(`[data-testid="card-container"] a[href*="/rooms/${id}"]`).parentElement;

test('R5-169: Karten nach Passt-Wert sortiert, Nein-Karten ausgeblendet, beides abschaltbar', { skip }, async () => {
  const chrome = chromeMock({ settings: { sortCards: true, hideUnfit: true }, 'l:222': { id: '222', vote: -1 } });
  const { doc } = makePage({ body: searchBody().replace('<main>', '<main style="display:grid">'), chrome });
  await until(() => doc.querySelector('[data-staymatch-badge]'));
  const orders = DEFAULT.map(c => +cardOf(doc, c.id).style.order);
  assert.ok(orders.every(o => o < 0) && new Set(orders).size === 4, String(orders));
  assert.equal(cardOf(doc, '222').style.display, 'none');
  assert.equal(Math.max(...orders), +cardOf(doc, '222').style.order, 'ausgeschlossen steht hinten');
  await chrome.storage.local.set({ settings: {} });
  await until(() => cardOf(doc, '222').style.display === '');
  assert.equal(cardOf(doc, '222').style.order, '');
  assert.equal(cardOf(doc, '222').style.opacity, '0.45', 'ohne Ausblenden wird wieder abgedunkelt');
});

test('R5-170: Kurse fest, Budget wird in die Währung der Seite umgerechnet', { skip }, async () => {
  require('../extension/rank.js');
  const R = globalThis.StayMatchRank;
  assert.equal(R.convertCurrency(100, 'EUR', 'CHF'), 94);
  assert.equal(R.convertCurrency(94, 'CHF', '€'), 100);
  assert.equal(R.convertCurrency(100, '€', 'kr'), null, 'unbekannt: nicht raten');
  const { doc } = makePage({ body: searchBody().replace(/ €/g, ' CHF'), chrome: chromeMock({ quick: { budgetNight: 100, budgetCurrency: '€' } }) });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  assert.match(shadow(doc, 'sm-search').textContent, /Budget umgerechnet: 100 € ≈ 94 CHF/);
  assert.equal(shadow(doc, 'sm-search').querySelector('input[type="number"]').value, '94');
});

test('R5-171: Karte zeigt „Neu seit letzter Suche“ und „Preis gesunken“', { skip }, async () => {
  const chrome = chromeMock();
  const first = makePage({ body: searchBody(DEFAULT.slice(0, 3)), chrome });
  await until(() => chrome.data.visits && first.doc.querySelector('[data-staymatch-badge]'));
  assert.doesNotMatch(first.doc.body.textContent, /Neu seit letzter Suche|Preis gesunken/, 'erster Besuch: nichts');
  for (const v of Object.values(chrome.data.visits)) v.curAt -= 864e5; // der erste Besuch liegt einen Tag zurück
  const cards = DEFAULT.map(c => c.id === '111' ? { ...c, price: 500 } : c);
  const { doc } = makePage({ body: searchBody(cards), chrome });
  const badge = id => cardOf(doc, id).querySelector('[data-staymatch-badge]')?.textContent || '';
  await until(() => /Neu seit/.test(badge('444')));
  assert.match(badge('444'), /Neu seit letzter Suche/);
  assert.match(badge('111'), /↓ Preis gesunken \(vorher 600 €\)/);
  assert.doesNotMatch(badge('222'), /Neu seit|gesunken/);
});

test('R5-172: Entfernung zur Kartenmitte und Passt-Wert auf der Unterkunftsseite auch ab Platz 11', { skip }, async () => {
  const url = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4&ne_lat=41.42&sw_lat=41.40&ne_lng=2.16&sw_lng=2.16';
  const chrome = chromeMock();
  const { doc } = makePage({ body: searchBody(), url, chrome });
  await until(() => chrome.data.lastSearch && shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  assert.match(shadow(doc, 'sm-search').textContent, /1,1 km von der Mitte deiner Karte/);
  const last = chrome.data.lastSearch;
  assert.equal(last.scores.length, last.order.length);
  assert.deepEqual(last.centre, { lat: 41.41, lon: 2.16 });

  const room = makePage({ body: '<h1>Loft</h1>', url: 'https://www.airbnb.de/rooms/999', chrome: chromeMock({ lastSearch: { order: ['1', '999'], scores: [90, 63], top: [], centre: null } }) });
  await until(() => /Passt-Wert 63\/100/.test(shadow(room.doc, 'sm-room')?.textContent || ''));
  assert.match(shadow(room.doc, 'sm-room').textContent, /Passt-Wert 63\/100/);
});
