// Entfernung je Unterkunft zu den Highlights des Viertels: Web-App → Reise → Brücke/Import → Panel.
const test = require('node:test');
const assert = require('node:assert');
const D = require('./helpers/dom.js');
const SM = (require('../web/scoring.js'), globalThis.StayMatch);

const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);
const area = { name: 'Gràcia', lat: 41.4, lon: 2.16, group: { total: 80, min: 80, scores: [80] } };
const poi = (cat, name, lat, tags = {}) => ({ cat, name, lat, lon: 2.16, tags });

test('tripOf: je bis zu 2 benannte Bars, Parks und Sehenswürdigkeiten, Cafés zählen nicht als Park', () => {
  const pois = [poi('party', 'Bar A', 41.401, { amenity: 'bar' }), poi('party', 'Bar B', 41.402), poi('party', 'Bar C', 41.403), poi('party', '', 41.4),
    poi('chill', 'Café X', 41.4001, { amenity: 'cafe' }), poi('chill', 'Parc Y', 41.403, { leisure: 'park' }),
    poi('sights', 'Weit weg', 41.45), poi('sights', 'Casa Z', 41.41, { wikidata: 'Q1' })];
  const trip = SM.tripOf({ city: 'Barcelona', ppl: [], wishes: [], areas: [area], pois, radius: 800 });
  assert.deepStrictEqual(trip.areas[0].spots.map(s => s.name), ['Bar A', 'Bar B', 'Parc Y', 'Casa Z']);
  assert.equal(SM.tripOf({ city: 'x', ppl: [], wishes: [], areas: [area] }).areas[0].spots, undefined);
});

test('Panel: zeigt je Unterkunft die Entfernung zum näheren Highlight', { skip }, async () => {
  const spots = [{ k: 'party', name: 'Bar Nah', lat: 41.401, lon: 2.16 }, { k: 'party', name: 'Bar Fern', lat: 41.41, lon: 2.16 },
    { k: 'chill', name: '<b>Parc</b>', lat: 41.404, lon: 2.16 }, { k: 'sights', name: 'Zu weit', lat: 41.5, lon: 2.16 }];
  const chrome = D.chromeMock({ trip: { savedAt: Date.now(), city: 'Barcelona', checkin: '2026-05-01', nights: 4, people: [], wishes: [], areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 80, min: 80, spots }] } });
  const { doc } = D.makePage({ body: D.searchBody(), chrome });
  const line = await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('.spots'));
  assert.equal(line.textContent, 'In der Nähe (Luftlinie): 🍸 Bar: Bar Nah ≈ 100 m · 🌳 Park/Strand: <b>Parc</b> ≈ 450 m');
  assert.equal(line.querySelector('b'), null);
});
