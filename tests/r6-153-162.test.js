// R6-153 bis R6-162: Aufbau des Plugins (schlanker Kern, Helfer, Router, Suchläufe).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const fs = require('node:fs');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until, sleep } = D;
test.after(D.closeAll);

test('R6-153: extension/core.js ohne Netz-Adressen und Abfragen, mit allem, was das Plugin braucht', () => {
  const src = fs.readFileSync(path.join(__dirname, '../extension/core.js'), 'utf8');
  assert.doesNotMatch(src, /overpass|nominatim|CATEGORIES|PRESETS/i);
  const ctx = vm.createContext({});
  vm.runInContext(src, ctx);
  const C = ctx.StayMatchCore;
  assert.deepEqual(Object.keys(C).sort(), ['AIRBNB_DOMAINS', 'APP_URL', 'RADIUS', 'VISIT_WINDOW_MS', 'distM', 'norm', 'tripOver']);
  assert.equal(C.norm('l’Eixample'), 'eixample');
  assert.equal(Math.round(C.distM({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }) / 1000), 111);
  // die Website behält den vollen Kern
  assert.equal(typeof require('../web/core.js').overpassQuery, 'function');
});

test('R6-156/157: h() macht aus false, null und undefined weder Text noch Attribut', { skip }, () => {
  const { w } = makePage();
  const e = w.StayMatchContent.h('div', { title: undefined, 'data-a': null, 'data-b': false, 'data-c': 0 }, false, null, undefined, 0, 'x');
  assert.equal(e.textContent, '0x');
  assert.deepEqual(e.getAttributeNames(), ['data-c']);
});

const ROOM = 'https://www.airbnb.de/rooms/111';
const ROOM_BODY = '<main><h1>Titel 111</h1></main>';

test('R6-158: wer die Unterkunft schnell verlässt, bekommt kein Raum-Panel auf der Suchseite', { skip }, async () => {
  const { w, doc, chrome, api } = makePage({ url: ROOM, body: ROOM_BODY, test: { roomDelay: 40 } });
  await sleep(10);
  w.history.pushState({}, '', '/s/Barcelona/homes');
  api.route();
  await sleep(100);
  assert.equal(doc.getElementById('sm-room'), null);
  assert.equal(chrome.data['l:111'], undefined, 'kein Besuch aus der falschen Seite');
  // auch ein direkter, verspäteter Lauf tut nichts
  await api.handleRoom('111');
  assert.equal(doc.getElementById('sm-room'), null);
});

test('R6-158: bleibt man, kommt das Raum-Panel wie bisher', { skip }, async () => {
  const { doc } = makePage({ url: ROOM, body: ROOM_BODY });
  assert.ok(await until(() => shadow(doc, 'sm-room')?.querySelector('.box')));
});

// Speicherzugriffe anhalten: hold() lässt den nächsten Lese-Zugriff der Suchseite warten
function gatedChrome(initial) {
  const chrome = chromeMock(initial), get = chrome.storage.local.get;
  let gate = null;
  chrome.storage.local.get = async k => {
    if (gate && Array.isArray(k) && k.includes('pool')) { const g = gate; gate = null; const r = await get(k); await g; return r; }
    return get(k);
  };
  chrome.hold = () => { let release, fail; gate = new Promise((res, rej) => { release = res; fail = rej; }); return { release, fail }; };
  return chrome;
}
const panelText = doc => shadow(doc, 'sm-search')?.querySelector('.box')?.textContent || '';
const card = (id, price) => ({ id, price, rating: '4.9', count: 100 });

test('R6-159: ein langsamer älterer Lauf überschreibt das Ergebnis des neueren nicht', { skip }, async () => {
  const chrome = gatedChrome();
  const slow = chrome.hold();
  const { doc, api } = makePage({ body: searchBody([card('111', 600)], false), chrome });
  await sleep(30); // erster Lauf hängt
  doc.body.innerHTML = searchBody([card('222', 450)], false);
  await api.handleSearch();
  assert.match(panelText(doc), /Titel 222/);
  const before = chrome.data.lastSearch.order.join();
  slow.release();
  await sleep(30);
  assert.equal(chrome.data.lastSearch.order.join(), before);
});

test('R6-159: nach dem Verlassen der Suche baut ein hängender Lauf kein Panel mehr', { skip }, async () => {
  const chrome = gatedChrome();
  const slow = chrome.hold();
  const { w, doc, api } = makePage({ body: searchBody(), chrome });
  await sleep(30);
  w.history.pushState({}, '', '/rooms/111');
  api.route();
  slow.release();
  await sleep(30);
  assert.equal(doc.getElementById('sm-search'), null);
});

test('R6-160: scheitert ein Speicherzugriff, wird dieselbe Seite beim nächsten Lauf bewertet', { skip }, async () => {
  const chrome = gatedChrome();
  const first = chrome.hold();
  const { doc, api } = makePage({ body: searchBody(), chrome, test: { diagDelay: 60_000 } });
  await sleep(30);
  first.fail(new Error('Speicher weg'));
  await sleep(30);
  assert.equal(shadow(doc, 'sm-search'), null);
  await api.handleSearch();
  assert.match(panelText(doc), /Titel 111/);
});

function setHidden(w, hidden) {
  Object.defineProperty(w.document, 'hidden', { get: () => hidden, configurable: true });
  w.document.dispatchEvent(new w.Event('visibilitychange'));
}

test('R6-161: im verdeckten Tab ruhen Beobachter und Abfrage, beim Zurückkommen wird nachgeholt', { skip }, async () => {
  const { w, doc } = makePage({ body: searchBody([card('111', 600)], false), test: { diagDelay: 60_000 } });
  assert.ok(await until(() => /Titel 111/.test(panelText(doc))));
  setHidden(w, true);
  doc.body.innerHTML = searchBody([card('222', 450)], false);
  w.history.pushState({}, '', '/s/Madrid/homes');
  await sleep(1150); // länger als das Abfrage-Intervall
  assert.doesNotMatch(panelText(doc), /Titel 222/);
  setHidden(w, false);
  assert.ok(await until(() => /Titel 222/.test(panelText(doc))));
  // danach beobachtet er wieder
  doc.body.innerHTML = searchBody([card('333', 500)], false);
  assert.ok(await until(() => /Titel 333/.test(panelText(doc))));
});

test('R6-161: ein im Hintergrund geöffneter Tab wird einmal gelesen', { skip }, async () => {
  const chrome = gatedChrome(), first = chrome.hold(); // Einstellungen laden, die Wertung wartet noch
  const { w, doc } = makePage({ body: searchBody(), chrome, test: { diagDelay: 60_000 } });
  setHidden(w, true);
  first.release();
  assert.ok(await until(() => /Titel 111/.test(panelText(doc))));
});

test('R6-162: dieselbe Reise noch einmal gespeichert lässt das Panel stehen, eine geänderte baut es neu', { skip }, async () => {
  const trip = { savedAt: 1, city: 'Barcelona', people: ['a', 'b'], nights: 4, budget: 2400, checkin: '2026-05-01', areas: [] };
  const chrome = chromeMock({ trip });
  const { doc } = makePage({ body: searchBody(), chrome, test: { diagDelay: 60_000 } });
  const box = () => shadow(doc, 'sm-search')?.querySelector('.box');
  assert.ok(await until(box));
  await sleep(30);
  const current = box();
  await chrome.storage.local.set({ trip: { ...trip } });
  await sleep(30);
  assert.equal(box(), current, 'unveränderte Reise: kein Neuaufbau');
  await chrome.storage.local.set({ trip: { ...trip, savedAt: 2, budget: 1800 } });
  assert.ok(await until(() => box() && box() !== current));
});
