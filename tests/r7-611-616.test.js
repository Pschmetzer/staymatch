const test = require('node:test');
const assert = require('node:assert');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const { StayMatchExtras: X } = globalThis;

test('R7-611: Höchstzahl an Tieren gegen die Reise', () => {
  const x = X.roomExtras({ rules: 'Max. 1 Haustier.' });
  assert.equal(x.petMax, 1);
  const over = X.roomNotes(x, { pets: 2 });
  assert.ok(over.warn.some(w => w === 'Haustiere: höchstens 1 Tier (ihr reist mit 2 Tieren)'), String(over.warn));
  const fits = X.roomNotes(x, { pets: 1 });
  assert.equal(fits.warn.length, 0);
  assert.ok(fits.info.some(w => w === 'Haustiere: höchstens 1 Tier'));
  assert.ok(X.roomNotes(X.roomExtras({ rules: 'Keine Katzen, max. 2 Tiere.' }), { pets: 1 }).warn.some(w => /keine Katzen/.test(w)));
});
