// I-304 Glücksrad und I-305 Viertel-Bingo: Rechnung (web/app-fun.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { spin, card, bingos, TASKS } = require('../web/app-fun.js');

test('Glücksrad: das gezogene Feld steht oben, das Rad dreht nur vorwärts', () => {
  for (const n of [2, 3]) for (let i = 0, from = 0; i < n; i++) {
    const r = spin(n, from, () => (i + 0.5) / n);
    assert.equal(r.i, i);
    assert.equal(Math.floor(((360 - r.deg % 360) % 360) / (360 / n)), i);
    assert.ok(r.deg > from + 360);
    from = r.deg;
  }
  assert.equal(spin(3, 0, () => 0.999999).i, 2);
});

test('Bingo: neun verschiedene Aufgaben, stabil je Viertel, nur mögliche Kategorien', () => {
  const a = card('Gracia@41.4000', { food: 3 }, 0);
  assert.equal(new Set(a).size, 9);
  assert.deepEqual(card('Gracia@41.4000', { food: 3 }, 0), a);
  assert.notDeepEqual(card('Gracia@41.4000', { food: 3 }, 1), a);
  for (let r = 0; r < 50; r++) for (const i of card('x', {}, r)) assert.equal(TASKS[i][0], null);
});
test('Bingo: Reihen, Spalten und Diagonalen zählen', () => {
  assert.equal(bingos([0, 1]), 0);
  assert.equal(bingos([0, 1, 2]), 1);
  assert.equal(bingos([0, 1, 2, 4, 6]), 2);
});
