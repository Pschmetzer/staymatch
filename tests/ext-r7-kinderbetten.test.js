// R7-579: zwei Kinder teilen sich ein Doppelbett, Erwachsene nicht.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/i18n.js');
globalThis.window = globalThis;
require('../extension/core.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

test('bedScore mit „eigenes Bett“ und Kindern', () => {
  const l = { bedKinds: { double: 2, single: 1 }, beds: 3 };
  assert.equal(R.bedScore(l, 5, true), 0.25);
  assert.equal(R.bedScore(l, 5, true, 4), 1); // 3 Betten + 2 geteilte Doppelbetten
  assert.equal(R.bedScore(l, 5, true, 2), 0.65); // 4 Plätze
  assert.equal(R.bedScore(l, 5, true, 1), 0.25); // ein Kind allein teilt nicht
  assert.equal(R.bedScore({ bedKinds: { single: 2 } }, 4, true, 2), 0.25); // ohne Doppelbett ändert sich nichts
});
