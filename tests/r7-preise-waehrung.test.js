// R7-41/R7-42: keine erfundene „€“-Angabe, Beträge überall gerundet und gruppiert
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js'); require('../extension/i18n.js'); require('../extension/rank.js'); require('../extension/extras.js');
const X = globalThis.StayMatchExtras;
const list = currency => Array.from({ length: 12 }, (_, i) => ({ id: String(i), totalPrice: 1000 + i * 100, isTotal: false, currency, rating: 4 + i / 12, reviewCount: 10 }));

test('R7-41: Preisrahmen und Stern-Preis ohne gelesene Währung ohne „€“', () => {
  const anchor = X.priceAnchor(list(null), { nights: 2 });
  assert.equal(anchor.currency, null);
  assert.doesNotMatch(anchor.text, /€/);
  assert.doesNotMatch(X.starPrice(list(null), { nights: 2 }), /€/);
});

test('R7-41: gelesene Währung steht weiter da', () => {
  assert.match(X.priceAnchor(list('$'), { nights: 2 }).text, /1\.\d{3} \$/);
  assert.match(X.starPrice(list('€'), { nights: 2 }), /€/);
});

test('R7-42: money rundet und gruppiert, ohne Währung nur die Zahl', () => {
  const R = globalThis.StayMatchRank;
  assert.equal(R.money(1234.5, '€'), '1.235 €');
  assert.equal(R.money(12000, null), '12.000');
});
