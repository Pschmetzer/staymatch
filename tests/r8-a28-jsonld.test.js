// R8-A28: JSON-LD containsPlace für Betten und Ausstattung (synthetische Daten, nichts kopiert)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
const P = globalThis.StayMatchParse;

const place = (o) => ({ containsPlace: { '@type': 'Accommodation', ...o } });

test('Betten, Schlafzimmer, Bäder und Gäste aus containsPlace', () => {
  const r = P.ldPlace(place({ numberOfBedrooms: 2, numberOfBathroomsTotal: 1.5, occupancy: { '@type': 'QuantitativeValue', value: 5 },
    bed: [{ typeOfBed: 'Queen', numberOfBeds: 1 }, { typeOfBed: 'Single', numberOfBeds: 2 }, { typeOfBed: 'Sofa Bed', numberOfBeds: 1 }, { typeOfBed: 'Crib', numberOfBeds: 1 }] }));
  assert.deepEqual(r, { bedrooms: 2, baths: 1.5, maxGuests: 5, beds: 4, sleeps: 5, bedKinds: { double: 1, single: 2, sofa: 1 } });
});

test('Unbekannte Bettart: nur die Anzahl, keine geratenen Schlafplätze', () => {
  assert.deepEqual(P.ldPlace(place({ bed: { typeOfBed: 'Hängematte', numberOfBeds: 2 } })), { beds: 2 });
});

test('Ausstattung: false fällt weg, Kennungen werden lesbar, Regeln zählen nicht', () => {
  const { amenityText } = P.ldPlace(place({ amenityFeature: [{ name: 'ac', value: true }, { name: 'washerDryer', value: true }, { name: 'pool', value: false }, { name: 'petsAllowed', value: true }, { name: 'wifi', value: true }] }));
  const a = P.amenities(amenityText);
  assert.ok(a.ac && a.washer && a.wifi && !a.pool);
  assert.ok(!/pets/i.test(amenityText));
});

test('Mehrere Zimmer oder Unsinn ergeben nichts', () => {
  assert.deepEqual(P.ldPlace({ containsPlace: [{ numberOfBedrooms: 1 }, { numberOfBedrooms: 1 }] }), {});
  assert.deepEqual(P.ldPlace({ containsPlace: 'x' }), {});
  assert.deepEqual(P.ldPlace(null), {});
  assert.deepEqual(P.ldPlace(place({ numberOfBedrooms: -1, occupancy: 'viele', bed: 'ein Bett' })), {});
});

const D = require('./helpers/dom.js');

test('Unterkunftsseite: containsPlace füllt Lücken, die Seite selbst geht vor', { skip: !D.JSDOM && 'jsdom fehlt' }, async (t) => {
  t.after(D.closeAll);
  const ld = { name: 'Loft', aggregateRating: { ratingValue: '4.8', ratingCount: 5 }, ...place({ numberOfBedrooms: 3, occupancy: { value: 6 },
    bed: [{ typeOfBed: 'Double', numberOfBeds: 2 }], amenityFeature: [{ name: 'wifi', value: true }, { name: 'pool', value: true }] }) };
  const read = async (body) => {
    const chrome = D.chromeMock();
    D.makePage({ body: `<script type="application/ld+json">${JSON.stringify(ld)}</script><div data-testid="book-it-default">100 € pro Nacht</div>${body}`, url: 'https://www.airbnb.de/rooms/4242', chrome });
    await D.until(() => chrome.data['l:4242']);
    return chrome.data['l:4242'];
  };
  const bare = await read('');
  assert.deepEqual([bare.bedrooms, bare.beds, bare.sleeps, bare.maxGuests], [3, 2, 4, 6]);
  assert.deepEqual(bare.amenities, { wifi: true, pool: true });
  const dom = await read('<div data-section-id="OVERVIEW_DEFAULT"><div>1 Schlafzimmer</div><div>1 Bett</div></div><div data-section-id="AMENITIES_DEFAULT"><div>Küche</div></div>');
  assert.deepEqual([dom.bedrooms, dom.beds, dom.sleeps ?? null, dom.maxGuests], [1, 1, null, 6]);
  assert.equal(dom.amenities.kitchen, true); assert.equal(dom.amenities.pool, false);
});
