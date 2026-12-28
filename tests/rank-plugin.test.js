// Runde 5, R5-111 bis R5-114 (und das Kennzeichen aus R5-109) im Plugin.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const skip = !D.JSDOM && 'jsdom nicht installiert';
const { makePage, searchBody, chromeMock, shadow, until, sleep } = D;
test.after(D.closeAll);

test('R5-111: zwischen zwei Vierteln wird nach Abstand gewichtet, weit weg zählt der Name nicht', () => {
  const areas = [{ name: 'Mitte', lat: 52.520, lon: 13.400, total: 80 }, { name: 'Wedding', lat: 52.530, lon: 13.400, total: 40 }];
  const mid = R.areaFor({ lat: 52.525, lon: 13.400 }, areas);
  assert.ok(mid.total > 55 && mid.total < 65, String(mid.total));
  const close = R.areaFor({ lat: 52.521, lon: 13.400 }, areas);
  assert.equal(close.name, 'Mitte'); assert.ok(close.total > 70 && close.total < 80, String(close.total));
  assert.equal(R.areaFor({ lat: 48.137, lon: 11.575, locality: 'Mitte' }, areas), null); // München, Berliner Reise
  assert.equal(R.areaFor({ locality: 'Mitte' }, areas).total, 80); // ohne Koordinaten bleibt der Namensabgleich
});

test('R5-112: Vergleich markiert den besten Wert je Zeile, nicht bei Gleichstand oder gemischter Währung', () => {
  const L = (id, o) => ({ id, rating: 4.8, reviewCount: 50, currency: '€', isTotal: true, badges: [], ...o });
  const rows = l => Object.fromEntries(R.compareRows(R.rankListings(l, { people: 2, nights: 4 }), { people: 2 }).map(r => [r.label, r]));
  const two = [L('a', { totalPrice: 400, baths: 1 }), L('b', { totalPrice: 600, baths: 2 })];
  const r = rows(two), a = R.rankListings(two, { people: 2, nights: 4 }).map(l => l.id);
  assert.deepEqual(r.Gesamtpreis.best, a.map(id => id === 'a'));
  assert.deepEqual(r['Bäder'].best, a.map(id => id === 'b'));
  assert.deepEqual(r.Sterne.best, [false, false]);
  assert.deepEqual(rows([two[0], { ...two[1], currency: '£' }]).Gesamtpreis.best, [false, false]);
});

test('R5-113: außerhalb von Suche und Unterkunft wird die Seite nicht beobachtet', { skip }, async () => {
  const { w, api, doc } = makePage({ body: '', url: 'https://www.airbnb.de/experiences', chrome: chromeMock() });
  await sleep(30);
  let observed = 0;
  const { observe, disconnect } = w.MutationObserver.prototype;
  w.MutationObserver.prototype.observe = function (...a) { observed++; return observe.apply(this, a); };
  w.MutationObserver.prototype.disconnect = function () { observed--; return disconnect.call(this); };
  api.route();
  assert.equal(observed, 0);
  w.history.pushState({}, '', '/s/Barcelona/homes?adults=4'); api.route();
  assert.equal(observed, 1);
  doc.body.innerHTML = searchBody(); // nachgeladene Treffer: der Observer baut das Panel
  assert.ok(await until(() => shadow(doc, 'sm-search')?.querySelector('.item.hotel'), 900));
  w.history.pushState({}, '', '/experiences'); api.route();
  assert.equal(observed, 0);
});

test('R5-114: Kartenverschieben behält das Panel; getippter Betrag übersteht einen Neuaufbau', { skip }, async () => {
  const { doc, w, api, chrome } = makePage({ body: searchBody(), chrome: chromeMock() });
  const box = await until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
  w.history.pushState({}, '', '/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4&search_type=user_map_move&ne_lat=41.5&zoom_level=13&search_by_map=true');
  api.route(); await sleep(80);
  assert.equal(shadow(doc, 'sm-search').querySelector('.box'), box, 'Panel wurde neu gebaut');
  const input = () => shadow(doc, 'sm-search').querySelector('input[data-sm="budget"]');
  input().focus(); input().value = '12';
  doc.querySelector('main').insertAdjacentHTML('beforeend', D.cardHtml({ id: '555', price: 480, rating: '4.7' }));
  await api.handleSearch();
  assert.match(shadow(doc, 'sm-search').querySelector('.box').textContent, /5 Unterkünfte/, 'neue Treffer zeichnen das Panel neu'); // seit R6-42 bleibt der Kasten selbst stehen
  assert.equal(input().value, '12');
  assert.equal(shadow(doc, 'sm-search').activeElement, input());
  assert.equal(chrome.data.quick?.budgetNight ?? null, null, 'noch nicht gespeichert');
  input().blur();
  assert.ok(await until(() => chrome.data.quick?.budgetNight === 12));
});
