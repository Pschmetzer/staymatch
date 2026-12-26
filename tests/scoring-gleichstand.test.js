// Nr. 578: gerechnet wird ungerundet, bei Gleichstand zählt der Durchschnitt.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const P = w => ({ name: 'x', w });

test('groupScore rechnet ungerundet weiter, Anzeige bleibt ganzzahlig', () => {
  const g = SM.groupScore({ food: 0.504, party: 0.496 }, [P({ food: 1 }), P({ party: 1 })], 0.5);
  assert.deepEqual(g.scores, [50, 50]);
  assert.ok(Math.abs(g.exact.avg - 50) < 1e-9 && Math.abs(g.exact.total - 49.8) < 1e-9, `${g.exact.total}`);
  assert.deepEqual(Object.keys(g), ['total', 'scores', 'min', 'avg']);
});

test('gleich angezeigte Werte werden nach dem genauen Wert geordnet, nicht nach der Eingabe', () => {
  const area = (name, food) => ({ name, group: SM.groupScore({ food }, [P({ food: 1 })]) });
  const low = area('low', 0.496), high = area('high', 0.504);
  assert.equal(low.group.total, high.group.total);
  for (const list of [[low, high], [high, low]]) assert.deepEqual(SM.sortAreas(list, 'fair').map(a => a.name), ['high', 'low']);
});

test('gleicher Gesamtwert: höherer Durchschnitt zuerst', () => {
  const two = (name, a, b) => ({ name, group: SM.groupScore({ food: a, party: b }, [P({ food: 1 }), P({ party: 1 })], 1) });
  const flat = two('flat', 0.4, 0.4), more = two('more', 0.4, 0.8);
  assert.equal(flat.group.exact.total, more.group.exact.total);
  assert.deepEqual(SM.sortAreas([flat, more], 'fair').map(a => a.name), ['more', 'flat']);
});
