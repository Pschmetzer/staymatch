// Typ-Wechsel: welche Person kippt mit einem anderen Typ Platz 1?
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const area = (name, norm) => ({ name, norm: { ...Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, 0])), ...norm }, counts: {}, nearest: {} });
const bars = area('Raval', { party: 1, food: 0.5, transit: 0.5 }), park = area('Gràcia', { chill: 1, food: 0.5, transit: 0.5 });
const ppl = [{ name: 'Tom', type: 'party' }, { name: 'Sara', type: 'party' }];
const run = (people, best = bars) => SM.typeSwitches([bars, park], people, 0.6, best, 800, 4);

test('Wechsel auf Chill kippt Platz 1 und steht als Satz da', () => {
  const list = run(ppl);
  assert.equal(list.length, 1); // beide kippen zum selben Viertel: nur ein Satz
  assert.deepEqual([list[0].name, list[0].type, list[0].area], ['Tom', 'chill', 'Gràcia']);
  assert.equal(SM.switchText(list), 'Wenn Tom auf Chill wechselt, gewinnt Gràcia.');
});

test('ohne Wechsel oder allein: nichts', () => {
  assert.deepEqual(SM.typeSwitches([bars], ppl, 0.6, bars, 800, 4), []);
  assert.deepEqual(run([ppl[0]]), []);
  assert.equal(SM.switchText([]), '');
});
