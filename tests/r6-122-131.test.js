// Backlog R6-122 bis R6-131: Wertung des Plugins
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const { StayMatchRank: R, StayMatchHints: H, StayMatchExtras: X } = globalThis;

test('R6-122: ohne bekannte Teile weniger als 50, Datenlage als Vergleichszeile', () => {
  const none = R.scoreListing({ id: '1' }, {});
  assert.equal(none.coverage.have, 0);
  assert.ok(none.score < 45, String(none.score));
  const rows = R.compareRows([{ id: '1', rank: none }], {});
  assert.equal(rows.find(r => r.label === 'Datenlage').cells[0], '0/6');
});

test('R6-123: eine Preiszeile für Panel und Liste', () => {
  const base = { id: '1', totalPrice: 100, currency: '€', isTotal: false };
  const ok = R.scoreListing(base, { nights: 2, budget: 400 });
  assert.equal(ok.priceLine.warn, false);
  assert.equal(ok.why.filter(x => x === ok.priceLine.text).length, 1);
  const over = R.scoreListing(base, { nights: 2, budget: 100 });
  assert.equal(over.priceLine.warn, true);
  assert.ok(over.warn.includes(over.priceLine.text));
  assert.equal(R.scoreListing({ id: '2' }, {}).priceLine, null);
});
