// IDEEN 672: Personen-Chips nach Wert sortiert (unzufriedenste zuerst), davor das Typ-Emoji.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js'); require('../web/i18n.js'); require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('byScore sortiert aufsteigend und merkt sich die Stelle in der Gruppe', () => {
  const ppl = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
  assert.deepEqual(SM.byScore({ group: { scores: [80, 30, 55] } }, ppl).map(x => [x.p.name, x.j, x.s]), [['B', 1, 30], ['C', 2, 55], ['A', 0, 80]]);
});

test('typeIcon: Emoji je Typ, „Ruhig“ und eigene Gewichte eigens', () => {
  assert.equal(SM.typeIcon({ type: 'party' }), '🎉');
  assert.equal(SM.typeIcon({ name: 'Mia', ...SM.typePerson('quiet') }), '🤫');
  assert.equal(SM.typeIcon({ type: 'chill', custom: { party: 1 } }), '⚙️');
});
