// R7-574: Geschmack eines Partners mischen, ohne die eigene Liste zu überschreiben.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/i18n.js');
globalThis.window = globalThis;
require('../extension/core.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

test('partnerItems: nur 👍 und nur Geschmacksfelder', () => {
  assert.deepEqual(R.partnerItems([
    { id: '1', vote: 1, locality: 'Gràcia', note: 'privat', hostId: '9', pricePerNight: 100, currency: '€' },
    { id: '2', vote: -1 },
  ]), [{ id: '1', vote: 1, locality: 'Gràcia', pricePerNight: 100, currency: '€' }]);
});

test('mergeTaste: beide 👍-Listen, Doppeltes einmal, eigene Liste unverändert', () => {
  const own = [{ id: '1', vote: 1, locality: 'Altstadt' }, { id: '2', vote: -1 }];
  const copy = JSON.parse(JSON.stringify(own));
  const both = R.mergeTaste(own, [{ id: '1', vote: 1, locality: 'Altstadt' }, { id: '2', vote: 1, locality: 'Hafen' }]);
  assert.deepEqual(own, copy);
  const taste = R.buildTaste(both);
  assert.equal(taste.likedCount, 2);
  assert.deepEqual(taste.localities, ['Altstadt', 'Hafen']);
  assert.equal(R.buildTaste(R.mergeTaste(own, null)).likedCount, 1);
});
