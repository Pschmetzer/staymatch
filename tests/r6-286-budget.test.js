// R6-286: Rechenregeln des Budgets (StayMatch.budgetSplit; app.js liest dafür nur die Felder aus).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const S = globalThis.StayMatch;

const split = (v, m, n, g) => ({ ...S.budgetSplit(v, m, n, g) });

test('budgetSplit: „gesamt“ wird auf Nächte und Personen verteilt', () => {
  assert.deepEqual(split(1200, 'total', 4, 3), { n: 4, total: 1200, perNight: 300, perPerson: 400, perPersonNight: 100 });
});

test('budgetSplit: „pro Person“ und „pro Nacht“ ergeben die Gesamtsumme', () => {
  assert.deepEqual(split(200, 'pp', 4, 3), { n: 4, total: 600, perNight: 150, perPerson: 200, perPersonNight: 50 });
  assert.deepEqual(split(150, 'night', 4, 3), { n: 4, total: 600, perNight: 150, perPerson: 200, perPersonNight: 50 });
});

test('budgetSplit: 0 Nächte teilt nie durch 0', () => {
  assert.deepEqual(split(500, 'total', 0, 2), { n: 0, total: 500, perNight: 0, perPerson: 250, perPersonNight: 0 });
  assert.deepEqual(split(100, 'night', 0, 2), { n: 0, total: 0, perNight: 0, perPerson: 0, perPersonNight: 0 });
  assert.deepEqual(split(100, 'pp', 0, 2), { n: 0, total: 200, perNight: 0, perPerson: 100, perPersonNight: 0 });
});

test('budgetSplit: ohne Personen und mit Budget 0 bleibt alles endlich', () => {
  assert.deepEqual(split(300, 'total', 3, 0), { n: 3, total: 300, perNight: 100, perPerson: 0, perPersonNight: 0 });
  assert.deepEqual(split(0, 'total', 3, 2), { n: 3, total: 0, perNight: 0, perPerson: 0, perPersonNight: 0 });
});

test('budgetSplit: krumme Beträge bleiben ungerundet (gerundet wird erst in der Anzeige)', () => {
  assert.equal(S.budgetSplit(100, 'total', 3, 1).perNight, 100 / 3);
});
