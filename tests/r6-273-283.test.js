// R6-273 bis R6-283 (IDEEN-runde6.md)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('R6-273: Gruppe als Text liest sich mit parseGroup wieder gleich', () => {
  const people = [...Object.keys(SM.PRESETS).map((type, i) => ({ name: `Gast${'abcdefghijklmnop'[i]}`, type })), { name: 'Party 1', type: 'chill' }, { name: '3 Musketiere', type: 'sport' }];
  const back = SM.parseGroup(SM.groupText(people));
  assert.deepEqual(back.map(p => [p.name, p.type]), people.map(p => [p.name, p.type]));
  assert.equal(SM.groupText([{ name: 'Lena', type: 'party' }, { name: 'Mia', type: 'chill' }]), 'Lena Party, Mia Chill');
});

test('R6-273: Trennzeichen im Namen zerteilen keine Person', () => {
  assert.equal(SM.parseGroup(SM.groupText([{ name: 'Tom & Jerry, und Co', type: 'sport' }])).length, 1);
});
