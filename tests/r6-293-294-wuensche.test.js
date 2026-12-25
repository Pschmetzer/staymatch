// R6-293 (Wünsche als Airbnb-Filter), R6-294 (Hinweis bei „Ganze Unterkunft“ + „Luxus“)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');

const S = globalThis.StayMatch;

const params = o => new URL(S.airbnbUrl({ lat: 41.4, lon: 2.16, name: 'Gràcia', city: 'Barcelona', ...o })).searchParams;

test('airbnbUrl: Superhost und WLAN werden zu Airbnb-Filtern, ohne Haken fehlen sie', () => {
  const on = params({ superhost: true, wifi: true });
  assert.equal(on.get('superhost'), 'true');
  assert.deepEqual(on.getAll('amenities[]'), ['4']);
  const off = params({});
  assert.equal(off.has('superhost'), false);
  assert.equal(off.has('amenities[]'), false);
});

