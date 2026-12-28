// Preisniveau je Viertel aus den gesehenen Suchtreffern (IDEEN 434)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../shared/core.js');
require('../web/scoring.js');
require('../extension/pool.js');
const SM = globalThis.StayMatch, P = globalThis.StayMatchPool;
const l = (id, totalPrice, extra = {}) => ({ id, lat: 40.00012, lon: 1.00049, totalPrice, currency: '€', isTotal: false, ...extra });

test('Plugin merkt je Unterkunft den neuesten Nachtpreis mit gerundeter Lage', () => {
  let s = P.mergePrices({}, [l('a', 80), l('b', 300, { isTotal: true }), l('c', 900, { monthly: true }), l('d', 50, { priceStale: true })], 3, 1000);
  assert.deepEqual(s, { a: [40, 1, 80, '€', 1000], b: [40, 1, 100, '€', 1000] });
  s = P.mergePrices(s, [l('a', 90)], 3, 2000);
  assert.equal(s.a[2], 90);
  assert.equal(Object.keys(P.mergePrices(s, [], 3, 2000 + 181 * 864e5)).length, 0);
});

test('Höchstzahl: die ältesten fallen zuerst', () => {
  let s = P.mergePrices({}, [l('alt', 80)], 1, 1);
  s = P.mergePrices(s, Array.from({ length: P.PRICE_MAX }, (_, i) => l('n' + i, 80)), 1, 2);
  assert.equal(Object.keys(s).length, P.PRICE_MAX);
  assert.equal(s.alt, undefined);
});

test('Median je Viertel erst ab 5 Unterkünften, nur eine Währung, nur im Umkreis', () => {
  const a = { lat: 40, lon: 1 }, near = [60, 70, 80, 90, 1000].map(p => [40, 1, p, '€']);
  assert.deepEqual(SM.seenPrice(a, [...near, [40, 1, 500, 'CHF'], [41, 1, 5, '€']]), { median: 80, currency: '€', n: 5 });
  assert.equal(SM.seenPrice(a, near.slice(0, 4)), null);
  assert.equal(SM.seenPrice(a, 'kaputt'), null);
});
