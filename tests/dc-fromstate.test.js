// fromState liest alle Felder aus einem selbst gebauten, gekürzten JSON, keine Airbnb-Kopie (dc-task:2160866164)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
const P = globalThis.StayMatchParse;
globalThis.atob = globalThis.atob || (s => Buffer.from(s, 'base64').toString());

const docWith = results => {
  const json = JSON.stringify({ niobeClientData: [[0, { data: { presentation: { staysSearch: { results: { searchResults: results } } } } }]] });
  return { getElementById: id => id === 'data-deferred-state-0' ? { textContent: json } : null, querySelectorAll: () => [] };
};
const listingId = id => Buffer.from('DemandStayListing:' + id).toString('base64');

test('fromState: Kennung, Texte, Sterne, Preis, Lage, Betten, Plaketten und Bilder', () => {
  const [l] = P.fromState(docWith([{
    propertyId: 'p-7',
    demandStayListing: { id: listingId('7001'), location: { coordinate: { latitude: 41.403, longitude: 2.157 } } },
    nameLocalized: { localizedStringWithTranslationPreference: 'Helle Wohnung mit Balkon' },
    title: 'Wohnung in Gràcia', eyebrowLocation: 'Gràcia', avgRatingLocalized: '4,91 (128)',
    structuredDisplayPrice: { primaryLine: { accessibilityLabel: '640 € Gesamtpreis' } },
    structuredContent: { primaryLine: [{ body: '2 Schlafzimmer' }], secondaryLine: [{ body: '3 Betten' }, { body: '1 Bad' }] },
    badges: [{ text: 'egal', loggingContext: { badgeType: 'SUPERHOST' } }],
    contextualPictures: [{ picture: 'https://a0.muscache.com/1.jpg' }, { picture: 'https://beispiel.invalid/werbung.jpg' }],
  }]));
  assert.deepEqual(
    [l.id, l.propertyId, l.title, l.kind, l.locality, l.rating, l.reviewCount, l.isNew, l.totalPrice, l.currency, l.isTotal, l.discounted],
    ['7001', 'p-7', 'Helle Wohnung mit Balkon', 'Wohnung in Gràcia', 'Gràcia', 4.91, 128, false, 640, '€', true, false]);
  assert.deepEqual([l.lat, l.lon, l.bedrooms, l.beds, l.baths, l.multiUnit, l.source], [41.403, 2.157, 2, 3, 1, false, 'state']);
  assert.deepEqual(l.badges, ['Superhost']);
  assert.equal(l.image, 'https://a0.muscache.com/1.jpg');
  assert.deepEqual(l.images, ['https://a0.muscache.com/1.jpg'], 'fremde Bild-Server fallen weg');
});

test('fromState: fehlende Angaben bleiben leer, ohne State kommt eine leere Liste', () => {
  const [l] = P.fromState(docWith([{ demandStayListing: { id: listingId('7002') }, avgRatingLocalized: 'Neu' }]));
  assert.deepEqual([l.id, l.title, l.locality, l.rating, l.isNew, l.totalPrice, l.lat, l.lon, l.beds, l.image], ['7002', '', null, null, true, null, null, null, null, null]);
  assert.deepEqual(P.fromState({ getElementById: () => null, querySelectorAll: () => [] }), []);
});
