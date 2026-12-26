// Erinnerungs-Karte (/erinnerung) und der Verweis dorthin (reise.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../web/erinnerung.js');
const R = require('../web/reise.js');
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch {}

test('Eintrag säubern: Pflichtfelder, Sterne, unbekannte Art; gleicher Ort am selben Tag ersetzt', () => {
  assert.equal(M.cleanEntry({ city: 'Rom', area: '', date: '2026-05-01' }), null);
  assert.equal(M.cleanEntry({ city: 'Rom', area: 'Monti', date: 'bald' }), null);
  const e = M.cleanEntry({ city: ' Rom ', area: 'Monti', date: '2026-05-01', stars: 9, vibe: '__proto__' });
  assert.deepEqual([e.city, e.stars, e.vibe], ['Rom', 0, 'mixed']);
  const l = M.addEntry(M.addEntry([], e), { ...e, stars: 4 });
  assert.equal(l.length, 1); assert.equal(l[0].stars, 4);
  assert.deepEqual(M.cleanList('kaputt'), []);
});

test('Verweis aus der App füllt das Formular', () => {
  assert.equal(R.vibeOf({ party: 0.2, clubs: 0.9, chill: 0.5 }), 'party');
  assert.equal(R.vibeOf({ chill: 0.2 }), 'mixed');
  const href = R.memoryLink('Rom', { name: 'Monti & Co', norm: { food: 0.8 } }, '2026-05-01');
  assert.match(href, /^\/erinnerung#/);
  assert.deepEqual(M.fromHash(href.slice(href.indexOf('#'))), { city: 'Rom', area: 'Monti & Co', vibe: 'food', date: '2026-05-01' });
});

test('Seite: merken, anzeigen, löschen', { skip: !JSDOM && 'jsdom fehlt' }, () => {
  const web = path.join(__dirname, '..', 'web');
  const dom = new JSDOM(fs.readFileSync(path.join(web, 'erinnerung.html'), 'utf8'), { url: 'http://localhost/erinnerung#c=Rom&a=Monti&v=food&d=2026-05-01', runScripts: 'outside-only' });
  const w = dom.window, $ = id => w.document.getElementById(id);
  Object.defineProperty(w.navigator, 'language', { value: 'de' });
  w.eval(fs.readFileSync(path.join(web, 'erinnerung.js'), 'utf8'));
  assert.equal($('area').value, 'Monti'); assert.equal($('vibe').value, 'food');
  $('add').dispatchEvent(new w.Event('submit', { cancelable: true }));
  assert.match($('entries').textContent, /Monti, Rom/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_memories')).length, 1);
  assert.equal($('cardBox').hidden, false);
  $('entries').querySelector('button').click();
  assert.equal($('entries').children.length, 0); assert.equal($('cardBox').hidden, true);
});

test('Jahresrückblick: zählt nur das Jahr, häufigste Art zuerst', () => {
  const e = (area, date, vibe, stars) => ({ city: 'Rom', area, date, vibe, stars });
  const list = [e('A', '2026-01-01', 'party', 3), e('B', '2026-03-01', 'party', 5), e('C', '2026-04-01', 'chill', 0), e('D', '2025-04-01', 'chill', 1)];
  const w = M.wrapped(list, '2026');
  assert.deepEqual([w.places, w.vibes[0], w.stars, w.best.area], [3, ['party', 2], 4, 'B']);
  assert.equal(M.wrappedLines(w, false)[0], 'Du warst 2× in: Party-Viertel');
  assert.equal(M.wrapped(list, '2024'), null);
});

test('Straße ansehen: drei Verweise mit gerundeten Koordinaten', () => {
  const l = R.streetLinks({ lat: 41.8947123, lon: 12.4922999 });
  assert.equal(l.length, 3);
  for (const [, href] of l) assert.match(href, /41\.89471.*12\.49230/);
});
