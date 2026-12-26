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

test('415: eigene Orte mit Entfernung, weit weg liegende (andere Stadt) bleiben weg', () => {
  const own = [{ lat: 41.406, lon: 2.16, name: 'Hotel XY' }, { lat: 41.45, lon: 2.16, name: 'Restaurant Z' }, { lat: 52.5, lon: 13.4, name: 'Berlin' }, { lat: NaN, lon: 1 }];
  const trip = tripOf({ own });
  assert.equal(trip.places.own.length, 3);
  assert.match(X.ownPlaces({ lat: 41.4, lon: 2.16 }, trip), /^Eure Orte \(Luftlinie\): Hotel XY 650 m, ≈ 11 Min\. zu Fuß · Restaurant Z 5,\d km$/);
  assert.equal(X.ownPlaces({ lat: 41.4, lon: 2.16 }, tripOf()), null);
  assert.deepEqual(tripOf({ pois: undefined, own: own.slice(0, 1) }).places, { own: [[41.406, 2.16, 'Hotel XY']] });
});

test('415: Ort per Name hinzufügen, Fehler wird gesagt', { skip }, async () => {
  const fs = require('node:fs'), path = require('node:path');
  const web = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
  const src = web('app-extra.js');
  const fn = src.slice(src.indexOf('  // Ein Ort per Name'), src.indexOf("  $('placesDel').onclick ="));
  const run = async (answer, data = { geo: { name: 'Barcelona', lat: 41.4, lon: 2.16 } }) => {
    const els = { placeName: { value: 'Hotel XY', addEventListener() {} }, placeAdd: {}, placesMsg: {}, city: { value: '' } };
    const saved = [], urls = [];
    const fetch = async u => { urls.push(u); return answer(); };
    new Function('$', 'A', 'C', 'SM', 't', 'st', 'placesUi', 'document', 'fetch', 'places', fn)(
      id => els[id], { data: () => data, rescore() {} }, require('../web/core.js'), SM, (s, v) => s.replace('{name}', v?.name), { set: (k, v) => saved.push([k, v]) }, () => {}, { documentElement: { lang: 'de' } }, fetch, []);
    await els.placeAdd.onclick();
    return { saved, urls, msg: els.placesMsg.textContent };
  };
  const ok = await run(() => ({ ok: true, json: async () => [{ lat: '41.406', lon: '2.16' }] }));
  assert.deepEqual(ok.saved, [['sm_places', [{ lat: 41.406, lon: 2.16, name: 'Hotel XY' }]]]);
  assert.match(decodeURIComponent(ok.urls[0]), /q=Hotel XY, Barcelona/);
  const far = await run(() => ({ ok: true, json: async () => [{ lat: '52.5', lon: '13.4' }] }));
  assert.equal(far.saved.length, 0); assert.match(far.msg, /nicht gefunden/);
  const down = await run(() => ({ ok: false, status: 503 }));
  assert.equal(down.saved.length, 0); assert.match(down.msg, /nicht erreichbar/);
});
