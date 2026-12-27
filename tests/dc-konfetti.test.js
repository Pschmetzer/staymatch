// IDEEN 686: Konfetti erst, wenn in einer Gruppe jede Person über 70 liegt.
const test = require('node:test');
const assert = require('node:assert/strict');
const { allAbove } = require('../web/app-fun.js');

test('Konfetti: alle über 70, mindestens zwei Personen', () => {
  assert.equal(allAbove([71, 88]), true);
  assert.equal(allAbove([70, 88]), false);
  assert.equal(allAbove([95]), false);
  assert.equal(allAbove([]), false);
});
