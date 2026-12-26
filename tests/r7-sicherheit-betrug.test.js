// R7-546/548/549/550/551/552/553: Sicherheit, Gastgeber und Lage auf der Unterkunftsseite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const { StayMatchExtras: X } = globalThis;

test('R7-546 Kamera/Lärmsensor: sichtbar, mit Party in der Gruppe als Warnung, auch aus dem Sicherheits-Abschnitt', () => {
  const x = X.roomExtras({ safety: 'Außenkameras auf dem Grundstück\nLärm-Dezibel-Messgerät' });
  const calm = X.roomNotes(x, {});
  assert.deepEqual(calm.show, ['Laut Inserat: Außenkamera und Lärmsensor']);
  assert.deepEqual(calm.warn.filter(w => /Kamera/.test(w)), []);
  const party = X.roomNotes(x, { partyPeople: 1 });
  assert.ok(party.warn.includes('Party in der Gruppe: laut Inserat Außenkamera und Lärmsensor'));
  assert.deepEqual(party.show, []);
  assert.deepEqual(X.roomNotes(X.roomExtras({ rules: 'Keine Außenkameras' }), {}).show, []);
});

test('R7-548 „seit 2 Monaten, 15 Inserate“ warnt, evtl. Agentur', () => {
  const P = globalThis.StayMatchParse;
  for (const t of ['Gastgeber seit 2 Monaten\n15 Inserate', '2\nMonate als Gastgeber\n15 Unterkünfte', '2 months hosting\n15 listings']) {
    assert.equal(P.hostInfo(t).months, 2, t);
    const n = X.roomNotes(X.roomExtras({ host: t }), { hostMonths: P.hostInfo(t).months });
    assert.ok(n.warn.some(w => /Neues Gastgeber-Konto mit 15.*evtl. eine Agentur/.test(w)), t);
  }
  assert.equal(P.hostInfo('Gastgeber seit 2016 · Mindestaufenthalt 2 Monate').months, null);
});

test('R7-549 neues Inserat: erfahrener Gastgeber statt Risiko, schwache Gesamtnote nicht', () => {
  const R = globalThis.StayMatchRank;
  assert.equal(X.hostRating('900\nBewertungen\n4,9 ★\nBewertung'), 4.9);
  assert.equal(X.hostRating('4.9\nRating\n2 years hosting'), 4.9);
  assert.equal(X.hostRating('1 Bewertung'), null);
  assert.equal(R.experiencedHost(900, 4.9), true);
  assert.equal(R.experiencedHost(900, 3.9), false);
  assert.equal(R.experiencedHost(null, null), false);
  const l = { id: '1', isNew: true, rating: null, title: 'Loft' };
  const score = hostRating => R.scoreListing(l, { people: 2, known: new Map([['1', { hostReviews: 900, hostRating }]]) });
  assert.ok(score(4.9).why.includes('neu, Gastgeber erfahren'));
  assert.ok(!score(4.9).warn.includes('neu, noch keine Bewertungen'));
  assert.ok(score(3.9).warn.includes('neu, noch keine Bewertungen'));
});

test('R7-550 Lage-Behauptung im Titel gegen Strände und Stationen', () => {
  const at = km => [41.38 + km / 111.32, 2.17];
  const trip = { areas: [{ name: 'A', lat: 41.38, lon: 2.17, total: 80 }], stations: [at(3)], beaches: [at(3)], bbox: [41.3, 2.1, 41.46, 2.24] };
  const claim = (title, t = trip) => X.locationClaim({ title, lat: 41.38, lon: 2.17 }, t);
  assert.match(claim('Loft, 5 Min. zur Metro'), /„5 Min\. zur Metro“.*Station.*3 km/);
  assert.match(claim('Flat 3 min walk to the beach'), /nächster Strand/);
  assert.match(claim('Wohnung am Strand'), /„am Strand“/);
  assert.equal(claim('Am Strandweg 3'), null, 'Straßenname');
  assert.equal(claim('10 min drive to beach'), null, 'Auto');
  assert.equal(claim('Ruhiges Loft'), null);
  assert.equal(claim('Am Strand', { ...trip, beaches: [at(0.8)] }), null, 'Airbnb-Unschärfe');
  assert.equal(claim('Am Strand', { ...trip, beaches: undefined }), null, 'keine Daten');
  assert.equal(claim('Am Strand', { ...trip, areas: [{ name: 'B', lat: 48, lon: 11, total: 80 }] }), null, 'andere Stadt');
});

test('R7-550 Viertel-Finder gibt Stationen und Strände mit, die Brücke prüft sie', async () => {
  require('../web/core.js'); require('../web/scoring.js');
  const poi = (lat, cat, tags = {}) => ({ lat, lon: 2.17, cat, tags });
  const t = globalThis.StayMatch.tripOf({ city: 'B', ppl: [], wishes: [], areas: [], pois: [poi(41.38001, 'transit'), poi(41.38002, 'transit'), poi(41.39, 'chill', { natural: 'beach' }), poi(41.4, 'food')] });
  assert.deepEqual(t.stations, [[41.38, 2.17]]);
  assert.deepEqual(t.beaches, [[41.39, 2.17]]);
  const vm = require('node:vm');
  const data = {};
  const store = { get: async () => ({}), set: async o => Object.assign(data, o) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../extension/bridge.js'), 'utf8'), {
    chrome: { storage: { local: store } }, location: { origin: 'https://staymatch.pro' }, window: { addEventListener() {} }, document: { documentElement: { dataset: {} } },
    localStorage: { getItem: () => JSON.stringify({ ...t, stations: [...t.stations, ['x', 1], [999, 1]] }) },
  });
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(JSON.parse(JSON.stringify(data.trip.stations)), [[41.38, 2.17]]);
});

test('R7-551 Sicherheit aus Bewertungen: eigene Kategorie, Lage und Wohnung getrennt', () => {
  const H = globalThis.StayMatchHints;
  const s = text => H.safety(H.reviewHintData(text));
  assert.deepEqual(s('Nachts fühlt man sich sicher.'), { area: ['👍 sichere Gegend'], flat: [] });
  assert.deepEqual(s('Der Hinterhof war dunkel.'), { area: ['⚠️ unsicher'], flat: [] });
  assert.deepEqual(s('Das Türschloss war kaputt.'), { area: [], flat: ['⚠️ Wohnung unsicher'] });
  assert.deepEqual(s('Die Wohnungstür ließ sich nicht abschließen.'), { area: [], flat: ['⚠️ Wohnung unsicher'] });
  assert.deepEqual(s('We felt unsafe in the apartment.'), { area: [], flat: ['⚠️ Wohnung unsicher'] });
  assert.deepEqual(s('The door did not lock.'), { area: [], flat: ['⚠️ Wohnung unsicher'] });
  assert.deepEqual(s('Die Wohnung war sehr sicher.'), { area: [], flat: ['👍 sichere Wohnung'] });
  assert.deepEqual(s('Nachts fühlt man sich nicht sicher.'), { area: ['⚠️ Gegend unsicher'], flat: [] });
  assert.deepEqual(s('Die Tür haben wir immer abgeschlossen.'), { area: [], flat: [] });
});

const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

test('R7-552 jede Betrugswarnung verlinkt die Schritte, auf Englisch die englische Seite', { skip }, async () => {
  const roomBody = text => `<script type="application/ld+json">${JSON.stringify({ name: 'Loft', aggregateRating: { ratingValue: '4.8', ratingCount: '55' } })}</script>${text}`;
  const link = doc => shadow(doc, 'sm-room')?.querySelector('a[href*="#verdacht"]');
  const scam = '<div data-section-id="DESCRIPTION_DEFAULT">Zahlung außerhalb von Airbnb ist günstiger.</div>';
  const en = makePage({ body: roomBody(scam), url: 'https://www.airbnb.de/rooms/779', chrome: chromeMock({ settings: { lang: 'en' } }) });
  const a = await until(() => link(en.doc));
  assert.equal(a.getAttribute('href'), 'https://staymatch.pro/en#verdacht');
  assert.equal(a.getAttribute('referrerpolicy'), 'no-referrer');
  // neues Konto mit vielen Inseraten
  const host = `<div data-section-id="MEET_YOUR_HOST">Gastgeber seit 2 Monaten\n15 Inserate</div>`;
  const many = makePage({ body: roomBody(host), url: 'https://www.airbnb.de/rooms/780', chrome: chromeMock() });
  assert.ok(await until(() => link(many.doc)), 'Konto-Warnung ohne Link');
  // Suchseite: Karte mit Betrugs-Befund aus einem früheren Besuch
  const known = Object.fromEntries(['111', '222', '333', '444'].map(id => ['l:' + id, { id, url: 'u', scamSignals: ['Test'], lastSeen: Date.now(), visits: 1 }]));
  const search = makePage({ body: searchBody(), chrome: chromeMock(known) });
  assert.ok(await until(() => shadow(search.doc, 'sm-search')?.querySelector('li a[href*="#verdacht"]')), 'Suchkarte ohne Link');
});

test('R7-553 Unterkunftsseite nennt die unscharfe Lage nahe einer Viertelgrenze', { skip }, async () => {
  const body = `<script type="application/ld+json">${JSON.stringify({ name: 'Loft', geo: { latitude: 41.38, longitude: 2.17 }, aggregateRating: { ratingValue: '4.8', ratingCount: '55' } })}</script>`;
  const area = (name, lon) => ({ name, lat: 41.38, lon, total: 80 });
  const panel = async areas => {
    const { doc } = makePage({ body, url: 'https://www.airbnb.de/rooms/781', chrome: chromeMock({ trip: { savedAt: Date.now(), city: 'Barcelona', areas } }) });
    return (await until(() => shadow(doc, 'sm-room')?.querySelector('.box'))).textContent;
  };
  assert.match(await panel([area('A', 2.171), area('B', 2.1685)]), /Grenzlage: zwischen A \(80\) und B \(80\).*±500 m genau/);
  assert.doesNotMatch(await panel([area('A', 2.171), area('B', 2.19)]), /Viertelgrenze|Grenzlage/);
});

test('R7 Review: Verneinungen, zusammengesetzte Dauer, Datenfläche, Strände, Sicherung, Warnung in anderer Sprache', () => {
  for (const safety of ['No exterior security cameras on property', 'No noise decibel monitors']) assert.deepEqual(X.roomNotes(X.roomExtras({ safety }), {}).show, [], safety);
  const H = globalThis.StayMatchHints;
  for (const x of ['There was no break-in.', 'Zum Glück gab es keinen Einbruch.', 'Es wurde nie eingebrochen.']) assert.deepEqual(H.safety(H.reviewHintData(x)).flat, [], x);
  assert.deepEqual(H.safety(H.reviewHintData('Bei uns wurde eingebrochen.')).flat, ['⚠️ Wohnung unsicher']);
  const trip = { areas: [{ name: 'A', lat: 41.38, lon: 2.17, total: 80 }], beaches: [[41.41, 2.17]], bbox: [41.3, 2.1, 41.46, 2.24] };
  const claim = (title, t = trip) => X.locationClaim({ title, lat: 41.38, lon: 2.17 }, t);
  assert.equal(claim('1h 5 min to beach'), null);
  assert.equal(claim('Am Strand', { ...trip, bbox: [41.375, 2.1, 41.46, 2.24] }), null, 'Rand der Abfrage');
  assert.equal(claim('Am Strand', { ...trip, bbox: undefined }), null);
  // Radius 1500 m = 0,01347°: knapp innerhalb der gespeicherten Fläche reicht nicht, sie kann aus dem Cache verschoben sein
  assert.equal(claim('Am Strand', { ...trip, bbox: [41.366, 2.1, 41.46, 2.24] }), null, 'Cache-Rundung');
  assert.ok(claim('Am Strand', { ...trip, bbox: [41.365, 2.1, 41.46, 2.24] }));
  require('../web/core.js'); require('../web/scoring.js');
  const spot = (natural, extra) => ({ lat: 41.4, lon: 2.17, name: 'Mar', ...extra, ...(natural ? { natural } : {}) });
  assert.equal(globalThis.StayMatch.buildData([spot('', { leisure: 'park' }), spot('beach')]).beaches.length, 1);
  require('../extension/import.js');
  const back = globalThis.StayMatchImport.parseImport(JSON.stringify({ listings: {}, trip: { savedAt: 1, ...trip, stations: [[1, 2], ['x', 1]] } })).trip;
  assert.deepEqual([back.stations, back.beaches, back.bbox], [[[1, 2]], trip.beaches, trip.bbox]);
  const R = globalThis.StayMatchRank;
  assert.ok(R.isScamWarning('Hinweis (kein Beweis): x') && R.isScamWarning('Hint (not proof): x') && !R.isScamWarning('laut'));
});

test('R7 Review: Popup zeigt Zeile und Hilfe einer gespeicherten Suche mit Betrugswarnung', { skip }, async () => {
  const chrome = chromeMock({ settings: { lang: 'en' }, lastSearch: { at: Date.now(), url: 'https://www.airbnb.de/s/x/homes', top: [{ id: '1', title: 'Loft Mitte', score: 70, why: [], warn: ['Hinweis (kein Beweis): x'], url: 'https://www.airbnb.de/rooms/1' }] } });
  const html = fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8');
  const dom = new D.JSDOM(html.replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  dom.window.chrome = chrome; D.track(dom.window);
  for (const [, f] of html.matchAll(/<script src="([^"]+)"><\/script>/g)) dom.window.eval(D.src(f));
  const doc = dom.window.document;
  const a = await until(() => doc.querySelector('#list a[href*="#verdacht"]'));
  assert.ok(a, 'Link fehlt');
  assert.match(doc.getElementById('list').textContent, /Loft Mitte/);
  assert.doesNotMatch(doc.getElementById('list').textContent, /\[object/);
});

test('R7 Review 2: Schloss ohne Defekt, verkürzte Verneinung, zu lange Listen, Koordinaten als Text', () => {
  const H = globalThis.StayMatchHints, flat = x => H.safety(H.reviewHintData(x)).flat;
  for (const x of ['Die Wohnungstür mussten wir nicht abschließen. Sie verriegelt automatisch.', "There wasn't a break-in.", "We didn't have a break-in."]) assert.deepEqual(flat(x), [], x);
  for (const x of ['Wir konnten die Wohnungstür nicht abschließen.', 'Die Tür konnten wir nicht abschließen.']) assert.deepEqual(flat(x), ['⚠️ Wohnung unsicher'], x);
  const points = Array.from({ length: 501 }, () => [1, 2]);
  const back = globalThis.StayMatchImport.parseImport(JSON.stringify({ listings: {}, trip: { savedAt: 1, beaches: points, stations: [[1, 2]] } })).trip;
  assert.deepEqual([back.beaches, back.stations], [undefined, [[1, 2]]]);
  const trip = { areas: [{ name: 'A', lat: 41.38, lon: 2.17, total: 80 }], beaches: [[41.41, 2.17]], bbox: [41.3, 2.1, 41.46, 2.24] };
  assert.ok(X.locationClaim({ title: 'Am Strand', lat: '41.38', lon: '2.17' }, trip));
});

test('R7 Review 2: spät geladener Sicherheits-Abschnitt wird nachgelesen', { skip }, async () => {
  const body = `<script type="application/ld+json">${JSON.stringify({ name: 'Loft', aggregateRating: { ratingValue: '4.8', ratingCount: '55' } })}</script>`;
  const { doc } = makePage({ body, url: 'https://www.airbnb.de/rooms/782', chrome: chromeMock() });
  await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
  doc.body.insertAdjacentHTML('beforeend', '<div data-section-id="SAFETY_DEFAULT">Außenkamera vorhanden</div>');
  assert.ok(await until(() => /kamera/i.test(shadow(doc, 'sm-room')?.textContent || ''), 8000), 'Kamera fehlt');
});
