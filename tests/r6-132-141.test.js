// R6-132 bis R6-141: Vergleich, Passt-Wert als Wort, Bewertungstexte, Speicher, Erweiterungsupdate, Notiz, Fehlseiten.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const { makePage, chromeMock, searchBody, shadow, until, sleep } = D;
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

test('R6-132: Vergleich nennt die Luxus-Trefferwörter, ohne Luxus keine Zeile', () => {
  const rows = l => Object.fromEntries(R.compareRows(R.rankListings(l, { people: 2, nights: 4 }), { people: 2 }).map(r => [r.label, r]));
  const lux = rows([{ id: '1', title: 'Penthouse mit Dachterrasse', totalPrice: 200 }, { id: '2', title: 'Wohnung', totalPrice: 100 }]);
  assert.ok(lux.Luxus, 'Zeile fehlt');
  assert.ok(lux.Luxus.cells.some(c => /Penthouse/.test(c) && /Dachterrasse/.test(c)));
  assert.ok(lux.Luxus.cells.includes('–'));
  assert.equal(rows([{ id: '2', title: 'Wohnung', totalPrice: 100 }]).Luxus, undefined);
});

test('R6-133: Passt-Wert steht als Wort im Panel und im Vergleich', { skip }, async () => {
  assert.deepEqual([80, 75, 74, 55, 54].map(R.scoreWord), ['Gut', 'Gut', 'Mittel', 'Mittel', 'Schwach']);
  const { doc } = makePage({ body: searchBody(), chrome: chromeMock() });
  const box = await until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
  for (const el of box.querySelectorAll('.score')) {
    const [n, word] = el.textContent.split(' · ');
    assert.equal(word, R.scoreWord(+n));
  }
  assert.ok(box.querySelector('.score'));
});

test('R6-134: kein Export enthält fremde Bewertungstexte, der Import übernimmt keine', () => {
  require('../extension/i18n.js'); require('../extension/strings.js'); require('../extension/import.js');
  const I = globalThis.StayMatchImport;
  const l = { 1: { id: '1', title: 'Loft', note: 'meine', reviewTexts: ['Anna, Mai 2026: toll'] } };
  for (const out of [I.dropReviews(l), I.sanitizeListings(l)]) assert.ok(!JSON.stringify(out).includes('Anna'));
  assert.equal(I.dropReviews(l)['1'].note, 'meine');
  const r = I.parseImport(JSON.stringify({ format: I.FORMAT, version: 1, listings: l }));
  assert.equal(r.entries[0].reviewTexts, undefined);
  // beide Export-Stellen benutzen die Funktion
  const fs = require('node:fs'), path = require('node:path');
  for (const f of ['popup.js', 'options.js']) assert.match(fs.readFileSync(path.join(D.EXT, f), 'utf8'), /withPrivate \? I\.dropReviews\(listings\)/);
});

const ROOM = 'https://www.airbnb.de/rooms/111';
const ROOM_LD = '<script type="application/ld+json">{"name":"Loft Mitte","aggregateRating":{"ratingValue":"4.9","ratingCount":30}}</script>';
const REVIEW_BODY = '<div data-section-id="REVIEWS_DEFAULT">' + Array(6).fill('<div role="listitem">Anna sagt: tolle Lage hier</div>').join('') + '</div>';

test('R6-135: Bewertungstexte landen nicht im Speicher, die Dubletten-Warnung bleibt', { skip }, async () => {
  const chrome = chromeMock({ 'l:111': { id: '111', visits: 1, lastSeen: 1, reviewTexts: ['alt'] } });
  makePage({ url: ROOM, head: ROOM_LD, body: REVIEW_BODY, chrome });
  const saved = await until(() => chrome.data['l:111']?.reviewDup && chrome.data['l:111']);
  assert.ok(saved, 'nicht gespeichert');
  assert.equal(saved.reviewTexts, undefined);
  assert.ok(!JSON.stringify(saved).includes('Anna'));
  assert.deepEqual({ ...saved.reviewDup }, { n: 6, dup: 5 });
  assert.match(R.fakeReviewHint({ rating: 4.8, reviewCount: 30, reviewDup: saved.reviewDup }), /./);
  assert.equal(R.fakeReviewHint({ rating: 4.8, reviewCount: 30, reviewDup: { n: 6, dup: 0 } }), null);
});

test('R6-135: beim Update werden gespeicherte Texte ersetzt', async () => {
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const data = { 'l:1': { id: '1', title: 'x', reviewTexts: Array(6).fill('Anna: toll') }, settings: {} };
  let installed;
  const local = { get: async () => structuredClone(data), set: async o => Object.assign(data, o), remove: async () => {} };
  const chrome = { storage: { local, onChanged: { addListener() {} } }, runtime: { onStartup: { addListener() {} }, onInstalled: { addListener: f => { installed = f; } } }, action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {} } };
  const ctx = vm.createContext({ chrome, importScripts: (...n) => n.forEach(f => vm.runInContext(fs.readFileSync(path.join(D.EXT, f), 'utf8'), ctx)) });
  ctx.self = ctx;
  vm.runInContext(fs.readFileSync(path.join(D.EXT, 'background.js'), 'utf8'), ctx);
  installed();
  await until(() => !data['l:1'].reviewTexts);
  assert.equal(data['l:1'].reviewTexts, undefined);
  assert.equal(data['l:1'].reviewDup.dup, 5);
});

test('R6-137: der ganze Speicher wird nur einmal gelesen, Änderungen kommen trotzdem an', { skip }, async () => {
  const chrome = chromeMock({ 'l:1': { id: '1', vote: 1, schema: 2 } });
  const get = chrome.storage.local.get;
  let full = 0;
  chrome.storage.local.get = k => { if (k === null) full++; return get(k); };
  const { w } = makePage({ body: searchBody(), chrome });
  const SMC = w.StayMatchContent;
  await until(() => shadow(w.document, 'sm-search')?.querySelector('.box'));
  await chrome.storage.local.set({ 'l:2': { id: '2', vote: -1, schema: 2 } }); // wie aus einem anderen Tab
  const all = await SMC.allListings();
  assert.deepEqual(all.map(x => x.id).sort().join(), '1,2');
  await SMC.saveListing('1', { note: 'neu' });
  assert.equal((await SMC.allListings()).find(x => x.id === '1').note, 'neu');
  assert.equal(full, 1);
});

test('R6-138: Neuaufbau ohne Änderung schreibt weder Sammlung noch letzte Suche', { skip }, async () => {
  const chrome = chromeMock();
  const set = chrome.storage.local.set;
  const writes = [];
  chrome.storage.local.set = o => { writes.push(...Object.keys(o)); return set(o); };
  const { w, api } = makePage({ body: searchBody(), chrome });
  await until(() => shadow(w.document, 'sm-search')?.querySelector('.box'));
  await until(() => chrome.data.lastSearch);
  assert.equal(writes.filter(k => k === 'pool').length, 1);
  assert.equal(writes.filter(k => k === 'lastSearch').length, 1);
  writes.length = 0;
  w.StayMatchContent.search.reset(); // wie ein Neuaufbau mit denselben Daten
  await api.handleSearch();
  assert.deepEqual(writes.filter(k => k === 'pool' || k === 'lastSearch'), []);
  // älter als 5 Minuten: wird aufgefrischt, sonst liefe die Sammlung ab
  chrome.data.pool.at -= 6 * 60e3; chrome.data.lastSearch.at -= 6 * 60e3;
  w.StayMatchContent.search.reset();
  await api.handleSearch();
  assert.deepEqual(writes.filter(k => k === 'pool' || k === 'lastSearch').sort(), ['lastSearch', 'pool']);
});

test('R6-139: nach einem Erweiterungsupdate ruhen Beobachter und Tasten, das Panel bittet ums Neuladen', { skip }, async () => {
  const chrome = chromeMock();
  const { w, doc, api } = makePage({ body: searchBody(), chrome });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
  delete chrome.runtime.id;
  let calls = 0;
  for (const k of ['get', 'set', 'remove']) chrome.storage.local[k] = () => { calls++; throw new Error('Extension context invalidated.'); };
  doc.body.append(doc.createElement('div'));
  await until(() => /neu/.test(shadow(doc, 'sm-search').textContent) && !doc.querySelector('[data-staymatch-badge]'));
  const box = shadow(doc, 'sm-search').querySelector('.box');
  assert.match(box.textContent, /Lade die Seite neu/);
  assert.ok([...box.querySelectorAll('.body button')].every(b => b.disabled));
  assert.equal(doc.querySelectorAll('[data-staymatch-badge]').length, 0);
  await api.handleSearch();
  api.route();
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyV', altKey: true, shiftKey: true, bubbles: true }));
  await sleep(30);
  assert.equal(calls, 0);
});

for (const how of ['pagehide', 'visibilitychange']) {
  test(`R6-140: ${how} speichert die getippte Notiz sofort`, { skip }, async () => {
    const chrome = chromeMock();
    const { w, doc } = makePage({ url: ROOM, head: ROOM_LD, body: '<p></p>', chrome, test: { noteDelay: 60000 } });
    const ta = await until(() => shadow(doc, 'sm-room')?.querySelector('textarea'));
    await until(() => chrome.data['l:111']);
    ta.value = 'Balkon fehlt';
    ta.dispatchEvent(new w.Event('input'));
    if (how === 'visibilitychange') { Object.defineProperty(doc, 'visibilityState', { value: 'hidden', configurable: true }); doc.dispatchEvent(new w.Event(how)); }
    else w.dispatchEvent(new w.Event(how));
    assert.equal(chrome.data['l:111'].note, 'Balkon fehlt'); // ohne zu warten
    assert.equal(chrome.data['l:111'].title, 'Loft Mitte');
  });
}

test('R6-141: 404 oder Login-Wand zählt nicht als Besuch, ein Klick speichert trotzdem', { skip }, async () => {
  const chrome = chromeMock();
  const { w, doc } = makePage({ url: ROOM, head: '<title>Airbnb</title>', body: '<h1>404</h1>', chrome });
  const panel = await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
  await sleep(30);
  assert.equal(chrome.data['l:111'], undefined);
  [...panel.querySelectorAll('button')].find(b => b.textContent.includes('👍')).click();
  await until(() => chrome.data['l:111']);
  assert.equal(chrome.data['l:111'].vote, 1);
  assert.equal(chrome.data['l:111'].visits, 1);

  // Fehlseite zu einer bekannten Unterkunft: nichts überschreiben
  const known = chromeMock({ 'l:111': { id: '111', title: 'Loft Mitte', visits: 2, lastSeen: 1, schema: 2 } });
  const b = makePage({ url: ROOM, head: '<title>Airbnb</title>', body: '<h1>404</h1>', chrome: known });
  await until(() => shadow(b.doc, 'sm-room')?.querySelector('.box'));
  await sleep(30);
  assert.deepEqual({ ...known.data['l:111'] }, { id: '111', title: 'Loft Mitte', visits: 2, lastSeen: 1, schema: 2 });
});
