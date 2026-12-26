// IDEEN 122: Such-Links zu weiteren Portalen
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');
require(path.join(web, 'core.js'));
require(path.join(web, 'scoring.js'));
const SM = globalThis.StayMatch;

const base = { name: 'Gràcia', city: 'Barcelona', checkin: '2027-05-01', checkout: '2027-05-04', adults: 3, children: 0, infants: 0, perPersonNight: 80 };
const get = o => Object.fromEntries(SM.otherSearches({ ...base, ...o }).map(([n, u]) => [n, new URL(u)]));

test('Booking.com und Vrbo bekommen Ort, Daten und Gäste; Hostelworld erst bei kleinem Budget', () => {
  const l = get({});
  assert.deepEqual(Object.keys(l), ['Booking.com', 'Vrbo']);
  assert.equal(l['Booking.com'].searchParams.get('ss'), 'Gràcia, Barcelona');
  assert.equal(l['Booking.com'].searchParams.get('group_adults'), '3');
  assert.equal(l.Vrbo.searchParams.get('startDate'), '2027-05-01');
  const h = get({ perPersonNight: 30 }).Hostelworld;
  assert.equal(h.searchParams.get('q'), 'Barcelona');
  assert.equal(h.searchParams.get('guests'), '3');
  assert.ok(get({ backpacker: true }).Hostelworld);
  assert.equal(get({ perPersonNight: 30, children: 1 }).Hostelworld, undefined);
  assert.equal(get({ perPersonNight: 0 }).Hostelworld, undefined, 'ohne Budget keine Annahme');
});

test('Ohne vollständige Daten stehen keine Daten im Link; Namen werden im HTML maskiert', () => {
  assert.equal(get({ checkout: '' })['Booking.com'].searchParams.get('checkin'), null);
  assert.ok(!SM.otherSearchesHtml(SM.otherSearches(base), '"<x>').includes('<x>'));
});
