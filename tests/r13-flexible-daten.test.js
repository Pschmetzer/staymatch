const test = require('node:test'), assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const base = { lat: 41.4, lon: 2.16, name: 'Gràcia', city: 'Barcelona', checkin: '2030-01-07', checkout: '2030-01-11', adults: 2 };
test('flexible Daten: Monat statt fester Daten im Airbnb-Link', () => {
  const u = new URL(SM.airbnbUrl({ ...base, flexMonth: 'january', flexNights: 4 }));
  assert.equal(u.searchParams.get('date_picker_type'), 'flexible_dates');
  assert.deepEqual(u.searchParams.getAll('flexible_trip_dates[]'), ['january']);
  assert.deepEqual(u.searchParams.getAll('flexible_trip_lengths[]'), ['weekend_trip']);
  assert.equal(u.searchParams.get('checkin'), null);
  assert.equal(new URL(SM.airbnbUrl({ ...base, flexMonth: 'march', flexNights: 7 })).searchParams.get('flexible_trip_lengths[]'), 'one_week');
});
test('ohne flexMonth oder mit ungültigem Monat bleiben feste Daten', () => {
  for (const m of [undefined, '', 'januar']) {
    const u = new URL(SM.airbnbUrl({ ...base, flexMonth: m }));
    assert.equal(u.searchParams.get('checkin'), '2030-01-07'); assert.equal(u.searchParams.get('date_picker_type'), null);
  }
});
