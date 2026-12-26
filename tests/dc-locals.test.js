// Locals-Tipp: gute Versorgung und wenig Sehenswürdigkeiten
const test = require('node:test');
const assert = require('node:assert/strict');
const SM = (require('../web/scoring.js'), globalThis.StayMatch);

const area = (name, norm, total = 50) => ({ name, norm, group: { total } });

test('localScore: Versorgung zählt, Sehenswürdigkeiten ziehen ab', () => {
  const full = { transit: 1, food: 1, chill: 1, daily: 1, sights: 0 };
  assert.equal(SM.localScore(area('a', full)), 100);
  assert.equal(SM.localScore(area('a', { ...full, sights: 1 })), 0);
  assert.equal(SM.localScore(area('a', { transit: 1, food: 1, chill: 1, noData: 'daily' })), 100);
});

test('Sortierung local', () => {
  const tourist = area('Altstadt', { transit: 1, food: 1, chill: 1, daily: 1, sights: 0.9 }, 90);
  const local = area('Kiez', { transit: 0.7, food: 0.7, chill: 0.7, daily: 0.7, sights: 0.1 }, 40);
  assert.deepEqual(SM.sortAreas([tourist, local], 'local').map(a => a.name), ['Kiez', 'Altstadt']);
});
