// Zeitstempel je Unterkunft in der Sammlung mehrerer Suchseiten; alte Preise sind markiert
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, DEFAULT, shadow, until } = D;
test.after(D.closeAll);
require('../extension/pool.js');
const P = globalThis.StayMatchPool;

test('mergePool: jede Unterkunft trägt den Zeitpunkt ihres letzten Lesens', () => {
  const url = n => `https://www.airbnb.de/s/x/homes?items_offset=${n}`;
  const a = P.mergePool(null, url(0), [{ id: '1' }], 1000);
  const b = P.mergePool(a, url(18), [{ id: '2' }], 5000);
  assert.deepEqual([b.items['1'].at, b.items['2'].at], [1000, 5000]);
});

test('Panel: Karten zeigen das Alter des Preises, alte von früheren Seiten mit Warnung', { skip }, async () => {
  const chrome = chromeMock();
  const base = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4';
  makePage({ body: searchBody(DEFAULT.slice(0, 1)), url: base, chrome });
  await until(() => chrome.data.pool);
  chrome.data.pool.items['111'].at -= 45 * 60e3;
  const { doc } = makePage({ body: searchBody(DEFAULT.slice(1, 2)), url: base + '&items_offset=18', chrome });
  await until(() => shadow(doc, 'sm-search')?.querySelectorAll('.read-at').length === 2);
  const texts = [...shadow(doc, 'sm-search').querySelectorAll('.read-at')].map(e => `${e.className}: ${e.textContent}`).sort();
  assert.deepEqual(texts, ['muted read-at: Preis gerade eben gelesen', 'warn read-at: ⚠️ Preis vor 45 Min. gelesen – kann veraltet sein']);
});
