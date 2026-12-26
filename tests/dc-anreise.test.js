// Anreise und CO₂-Vergleich (anreise.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const { compare } = require('../web/anreise.js');

test('Zug ist am sparsamsten, Flug zu zweit am meisten; Werte für Hin und zurück', () => {
  const r = compare(500, 2);
  assert.deepEqual(r.map(x => x.mode), ['train', 'bus', 'car', 'plane']);
  assert.equal(r[0].kg, Math.round(2 * 625 * 26 / 1000));
  assert.equal(r[3].kg, 290);
});

test('allein im Auto liegt über dem Flug', () => {
  assert.equal(compare(500, 1).at(-1).mode, 'car');
});

test('volles Auto teilt den Ausstoß, kurze Strecken ohne Flug', () => {
  const kg = n => compare(500, n).find(x => x.mode === 'car').kg;
  assert.ok(kg(4) < kg(1) / 3.9);
  assert.equal(kg(9), kg(5));
  assert.ok(!compare(150, 2).some(x => x.mode === 'plane'));
});
