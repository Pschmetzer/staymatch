// R7-84: die Brücke prüft Typen und Wünsche schon beim Übernehmen.
const { test } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const D = require('./helpers/dom.js');
require('../extension/core.js');
require('../extension/rank.js');
const { PRESETS } = require('../shared/core.js');

function bridge(trip) {
  let stored = null;
  vm.runInNewContext(D.src('bridge.js'), { localStorage: { getItem: () => JSON.stringify(trip) }, chrome: { storage: { local: { set: o => { stored = o; } } } }, window: { addEventListener() {} }, document: { documentElement: { dataset: {} } } });
  return JSON.parse(JSON.stringify(stored.trip));
}

test('R7-84: alle bekannten Typen und Wünsche kommen durch, unbekannte nicht', () => {
  const R = globalThis.StayMatchRank, types = Object.keys(PRESETS), wishes = [...Object.keys(R.WISHES), ...Object.keys(R.REVIEW_WISHES)];
  assert.ok(types.length > 10 && wishes.length > 5);
  const known = bridge({ savedAt: 1, wishes, people: types.map(type => ({ name: 'A', type })) });
  assert.deepEqual(known.wishes, wishes);
  assert.deepEqual(known.people.map(p => p.type), types);
  const bad = bridge({ savedAt: 1, wishes: ['constructor', '<b>', 5, 'wifi'], people: [{ name: 'B', type: '__proto__' }] });
  assert.deepEqual(bad.wishes, ['wifi']);
  assert.deepEqual(bad.people, [{ name: 'B', type: '' }]);
});
