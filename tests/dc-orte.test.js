// Backlog IDEEN 413–415: Orte aus dem Viertel-Finder auf der Unterkunftsseite.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
require('../extension/core.js'); require('../extension/i18n.js'); require('../extension/strings.js');
require('../extension/parse.js'); require('../extension/extras.js');
const SM = globalThis.StayMatch, X = globalThis.StayMatchExtras;
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

// 0.001 Grad Breite ≈ 111 m
const AREA = { name: 'Gràcia', lat: 41.4, lon: 2.16, group: { total: 80, min: 70, scores: [80, 70] } };
const PPL = [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'sights' }];
const poi = (cat, lat, lon = 2.16, name = '', tags = {}) => ({ cat, lat, lon, name, tags });
const bars = Array.from({ length: 10 }, (_, i) => poi('party', 41.408 + i * 0.0001));
const tripOf = (more = {}) => SM.tripOf({ city: 'Barcelona', ppl: PPL, wishes: [], areas: [AREA], pois: [...bars, poi('party', 41.4)], ...more });

test('413: Partymeile ist die dichteste Barstraße, einzelne Bars zählen nicht', () => {
  const [lat] = tripOf().places.strip;
  assert.ok(lat >= 41.408 && lat <= 41.409, String(lat));
  assert.equal(tripOf({ pois: bars.slice(0, 5) }).places.strip, undefined);
  assert.equal(tripOf({ pois: undefined }).places, undefined);
});

test('413: Lage gegen Viertelmitte und Partymeile, Ruhe-Versprechen nahe der Meile warnt', () => {
  const trip = tripOf(), note = (lat, claims) => X.locationNote({ lat, lon: 2.16 }, trip, AREA, claims);
  assert.match(note(41.401).line, /^Lage: mitten in Gràcia · ≈ \d+ m zur Partymeile$/);
  assert.match(note(41.3928).line, /am Rand von Gràcia, ≈ 800 m von der Viertelmitte/);
  assert.equal(note(41.401).warn, null);
  assert.match(note(41.4085, [globalThis.StayMatchI18n.t('extras.claim.quiet')]).warn, /verspricht Ruhe/);
  assert.equal(note(41.5).line, null, 'zu weit weg');
  assert.equal(X.locationNote({ lat: null }, trip, AREA).line, null);
});

test('414: je Person die wichtigste Kategorie, ausgedünnt, mit Namen der Sehenswürdigkeit', () => {
  const trip = tripOf({ pois: [...bars, poi('sights', 41.405, 2.16, 'Kathedrale'), poi('sights', 41.402, 2.16, '')] });
  assert.deepEqual(trip.places.wants, ['party', 'sights']);
  assert.ok(trip.places.cats.party.length < bars.length, 'Raster dünnt aus');
  assert.deepEqual(trip.places.cats.sights, [[41.405, 2.16, 'Kathedrale']]);
  assert.match(X.personPlaces({ lat: 41.4, lon: 2.16 }, trip), /^Zu Fuß: Lena: ≈ 1\d Min\. \(nächste Bar\), Tom: ≈ 9 Min\. \(Kathedrale\)$/);
});

test('414: außerhalb der abgedeckten Umgebung lieber nichts als ein falscher „nächster“ Ort', () => {
  assert.equal(X.personPlaces({ lat: 41.39, lon: 2.16 }, tripOf()), null);
  assert.equal(X.personPlaces({ lat: 41.4, lon: 2.16 }, { places: {} }), null);
});

test('414: Brücke → Speicher → Unterkunftsseite', { skip }, async () => {
  const trip = tripOf({ pois: [...bars, poi('party', 41.4005), poi('sights', 41.403, 2.16, '<b>Dom</b>')] });
  const chrome = D.chromeMock({});
  const bridge = D.makePage({ url: 'https://staymatch.pro/app', chrome, scripts: [], body: '' });
  bridge.w.localStorage.setItem('sm_trip', JSON.stringify({ ...trip, places: { ...trip.places, cats: { ...trip.places.cats, 'böse<': [[1, 2]] } } }));
  bridge.w.eval(D.src('bridge.js'));
  assert.ok(await D.until(() => chrome.data.trip));
  assert.deepEqual(Object.keys(chrome.data.trip.places.cats).sort(), ['party', 'sights']);
  const ld = '<script type="application/ld+json">{"name":"Loft","geo":{"latitude":41.4,"longitude":2.16},"aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>';
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', chrome, body: ld });
  assert.ok(await D.until(() => D.shadow(p.doc, 'sm-room')?.querySelector('.box')));
  const box = D.shadow(p.doc, 'sm-room').querySelector('.box');
  assert.match(box.textContent, /Zu Fuß: Lena: ≈ 1 Min\. \(nächste Bar\), Tom: ≈ 5 Min\. \(<b>Dom<\/b>\)/);
});
