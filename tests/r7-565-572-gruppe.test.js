// R7-565, R7-569, R7-572: Hinweise für Gruppen, zwei Paare und Aussicht.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js'); require('../extension/i18n.js'); require('../extension/strings.js');
require('../extension/parse.js'); require('../extension/rank.js'); require('../extension/extras.js');
const X = globalThis.StayMatchExtras;

test('R7-565: Mindestalter und Besucherverbot warnen Party-Gruppen, sonst nur Hinweis', () => {
  const x = X.roomExtras({ rules: 'Mindestalter 25. Keine Besucher.' });
  const party = X.roomNotes(x, { people: 4, tripPeople: 4, partyPeople: 2 });
  assert.ok(party.warn.some(w => /Mindestalter 25/.test(w)));
  assert.ok(party.warn.some(w => /Keine Besucher/.test(w)));
  const calm = X.roomNotes(x, { people: 4, tripPeople: 4, partyPeople: 1 });
  assert.equal(calm.warn.length, 0);
  assert.ok(calm.info.some(w => /Mindestalter 25/.test(w)));
});
