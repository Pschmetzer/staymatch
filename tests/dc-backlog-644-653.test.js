// IDEEN I-644 bis I-653 (Viertel-Finder und Plugin)
const test = require('node:test');
const assert = require('node:assert');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const area = (n, extra = {}) => ({ name: `a${n}`, centerDist: 0, counts: Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, k === 'chill' ? n : 0])), ...extra });

test('I-644: Mindestzahl an Orten wächst mit der Stadt (5 im Dorf, 20 in der Metropole)', () => {
  assert.equal(SM.minPlaces([6, 8, 20].map(n => area(n))), 5);
  assert.equal(SM.minPlaces([90, 100, 110].map(n => area(n))), 10);
  assert.equal(SM.minPlaces([400, 500, 600].map(n => area(n))), 20);
  const names = areas => SM.eligibleAreas(areas, [{ w: { chill: 1 } }]).withData.map(a => a.name);
  assert.deepEqual(names([4, 6, 8].map(n => area(n))), ['a6', 'a8']);
  assert.deepEqual(names([15, 500, 600].map(n => area(n))), ['a500', 'a600']);
});

test('I-645: Unterkünfte im Viertel, ohne Aussage bei Daten ohne Ferienwohnungen', () => {
  require('../web/insights.js');
  const I = globalThis.StayMatchInsights, at = (kind, lat) => ({ kind, lat, lon: 2 });
  const a = { lat: 41, lon: 2 }, far = Array.from({ length: 5 }, () => at('apartment', 41.1));
  assert.equal(I.lodging(a, [at('hostel', 41)], 800), null);
  assert.equal(I.lodging(a, far, 800), 0);
  assert.equal(I.lodging(a, [...far, at('guest_house', 41.001), at('pharmacy', 41)], 800), 1);
});
