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

test('IDEEN 124: Haustiere gehen an den Airbnb-Link und überleben den Teilen-Link', () => {
  const q = o => new URL(SM.airbnbUrl({ lat: 41.4, lon: 2.1, name: 'Gràcia', city: 'Barcelona', adults: 2, ...o })).searchParams;
  assert.equal(q({ pets: 2 }).get('pets'), '2');
  assert.equal(q({ pets: 0 }).get('pets'), null);
  assert.equal(q({ pets: 99 }).get('pets'), '5');
  const people = [{ name: 'Ada', type: 'chill' }];
  assert.equal(SM.shareDecode(SM.shareEncode({ c: 'Rom', pe: 1, people, wishes: [], fairness: 0.6 })).form.pe, 1);
  assert.equal(SM.shareDecode(SM.shareEncode({ c: 'Rom', people, wishes: [], fairness: 0.6 })).form.pe, 0);
});

test('IDEEN 133: Strand- und U-Bahn-Filter', () => {
  const areas = [{ name: 'Küste', lat: 41.38, lon: 2.19 }, { name: 'Innen', lat: 41.42, lon: 2.12 }];
  const pois = [{ lat: 41.381, lon: 2.191, tags: { natural: 'beach' } }, { lat: 41.421, lon: 2.121, tags: { railway: 'subway_entrance' } }, { lat: 41.38, lon: 2.19, tags: { railway: 'tram_stop' } }];
  const names = o => SM.placeFilter(areas, pois, o).map(a => a.name);
  assert.deepEqual(names({}), ['Küste', 'Innen']);
  assert.deepEqual(names({ beach: true }), ['Küste']);
  assert.deepEqual(names({ subway: true }), ['Innen'], 'Straßenbahn zählt nicht');
  assert.deepEqual(names({ beach: true, subway: true }), []);
});
