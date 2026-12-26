// I-304 Glücksrad: Rechnung und Anzeige (web/app-fun.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { spin } = require('../web/app-fun.js');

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
