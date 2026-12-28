// R6-164 bis R6-168: Popup (synthetische Daten, jsdom).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { chromeMock, until } = D;
test.after(D.closeAll);

function popup(data, { session, lang } = {}) {
  const chrome = chromeMock({ ...(lang ? { settings: { lang } } : {}), ...data });
  if (session) chrome.storage.session = session;
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window; w.chrome = chrome; D.track(w);
  for (const f of ['core.js', 'rank.js', 'extras.js', 'import.js', 'popup.js']) w.eval(D.src(f));
  const $ = id => w.document.getElementById(id);
  return { w, chrome, doc: w.document, $ };
}
const ready = p => until(() => p.$('list').children.length);
const room = n => `https://www.airbnb.de/rooms/${n}`;
const TOP = { at: Date.now(), url: 'https://www.airbnb.de/s/Barcelona/homes', top: [{ id: '1', title: 'Loft', score: 90, url: room(1) }] };

test('R6-164: jeder Link in neuem Tab hat rel=noopener', { skip }, async () => {
  const p = popup({ lastSearch: TOP, 'l:1': { id: '1', title: 'Loft', vote: 1, url: room(1), lat: 41.4, lon: 2.1, lastSeen: Date.now() } });
  await ready(p);
  const check = () => { for (const a of p.doc.querySelectorAll('a[target="_blank"]')) assert.equal(a.getAttribute('rel'), 'noopener', a.outerHTML.slice(0, 120)); };
  check();
  assert.ok(p.doc.querySelector('#list a.item'));
  p.$('tab-liked').click();
  assert.ok(p.doc.querySelector('#likedTools svg a[target="_blank"]'), 'Pin in der Lageskizze');
  check();
});

const pic = 'https://a0.muscache.com/im/pictures/1.jpg';
test('R6-165: Empfehlungen mit Luxus-Marke und Foto (nur Airbnb-CDN, abschaltbar)', { skip }, async () => {
  const top = [{ ...TOP.top[0], image: pic + '?im_w=1200', lux: true }, { id: '2', title: 'Zimmer', score: 40, url: room(2), image: 'https://evil.example/x.jpg' }];
  const p = popup({ lastSearch: { ...TOP, top } });
  await ready(p);
  const rows = [...p.doc.querySelectorAll('#list a.item')];
  const img = rows[0].querySelector('img');
  assert.equal(img.getAttribute('src'), pic + '?im_w=240');
  assert.equal(img.getAttribute('alt'), '');
  assert.equal(img.getAttribute('referrerpolicy'), 'no-referrer');
  assert.equal(rows[0].querySelector('.lux').textContent, '✨ Luxus');
  assert.equal(rows[1].querySelector('img'), null, 'fremder Host wird nicht geladen');
  assert.equal(rows[1].querySelector('.lux'), null);
  img.dispatchEvent(new p.w.Event('error'));
  assert.equal(rows[0].querySelector('img'), null, 'kaputtes Bild verschwindet');
  const opt = p.$('optPhotos'); opt.checked = false; opt.dispatchEvent(new p.w.Event('change'));
  await until(() => p.chrome.data.settings?.panelPhotos === false && !p.doc.querySelector('#list img'));
  assert.equal(p.doc.querySelector('#list img'), null);
  for (const settings of [{ panelPhotos: false }, { blind: true }]) {
    const q = popup({ lastSearch: { ...TOP, top }, settings });
    await ready(q);
    assert.equal(q.doc.querySelectorAll('#list img').length, 0, JSON.stringify(settings));
  }
});

test('R6-165: die Suchseite speichert Bild und Luxus-Merkmal in lastSearch.top', { skip }, async () => {
  const chrome = chromeMock();
  D.makePage({ body: D.searchBody([{ ...D.DEFAULT[0], title: 'Penthouse mit Pool' }, D.DEFAULT[1]]), chrome });
  await until(() => chrome.data.lastSearch);
  const by = Object.fromEntries(chrome.data.lastSearch.top.map(l => [l.id, l]));
  assert.equal(by['111'].image, 'https://a0.muscache.com/111.jpg');
  assert.equal(by['111'].lux, true);
  assert.equal(by['222'].lux, false);
});

test('R6-166: Top-Treffer und Panel-Position im Popup, Hilfetexte in beiden Sprachen', { skip }, async () => {
  const p = popup({ settings: { topN: 5, panelPos: { x: 10, y: 20 } } });
  await until(() => p.$('optTopN').value === '5');
  assert.equal(p.$('optSide').value, 'free');
  const change = (id, v) => { p.$(id).value = v; p.$(id).dispatchEvent(new p.w.Event('change')); };
  change('optSide', 'left');
  await until(() => p.chrome.data.settings.panelSide === 'left');
  assert.equal(p.chrome.data.settings.panelPos, undefined);
  await until(() => p.$('optSide').querySelector('[value="free"]').hidden);
  change('optTopN', '3');
  await until(() => !('topN' in p.chrome.data.settings));
  assert.equal(p.doc.querySelectorAll('[data-i18n^="popup.help."]').length, 6);
  const en = popup({}, { lang: 'en' });
  await until(() => en.doc.querySelector('[data-i18n="popup.help"]').textContent === 'What do these settings do?');
});

test('R6-167: Verlauf zeigt relative Zeit, Älteres mit Datum und Uhrzeit', { skip }, async () => {
  const now = Date.now(), at = min => now - min * 60000;
  const p = popup(Object.fromEntries([['a', 0], ['b', 5], ['c', 185], ['d', 3 * 24 * 60]].map(([id, min]) => ['l:' + id, { id, title: id, lastSeen: at(min) }])));
  await ready(p);
  p.$('tab-all').click();
  const times = [...p.doc.querySelectorAll('#list time')];
  assert.equal(times[0].textContent, 'jetzt');
  assert.match(times[1].textContent, /^vor 5 Min/);
  assert.match(times[2].textContent, /^vor 3 Std/);
  assert.match(times[2].title, /\d{2}:\d{2}/);
  assert.match(times[3].textContent, /\d{4}.*\d{2}:\d{2}/);
});

function sessionMock() {
  const data = {};
  return { data, get: async k => (k in data ? { [k]: data[k] } : {}), set: async o => Object.assign(data, JSON.parse(JSON.stringify(o))), remove: async k => { delete data[k]; } };
}
const undoButton = p => [...p.doc.querySelectorAll('#list button')].find(b => b.textContent === 'Rückgängig');

test('R6-168: Rückgängig übersteht Tab-Wechsel und erneutes Öffnen des Popups', { skip }, async () => {
  const session = sessionMock();
  const p = popup({ 'l:1': { id: '1', title: 'Loft' } }, { session });
  await ready(p);
  p.$('wipe').click(); p.$('askBackup').checked = false; p.$('askOk').click();
  await until(() => undoButton(p));
  assert.ok(session.data.wipeUndo.until - Date.now() <= 10000);
  p.$('tab-all').click();
  assert.ok(undoButton(p), 'Knopf nach Tab-Wechsel noch da');
  // zweites Popup mit demselben Speicher: wie erneut geöffnet
  const q = popup(p.chrome.data, { session });
  await until(() => undoButton(q));
  undoButton(q).click();
  await until(() => q.chrome.data['l:1'] && !undoButton(q));
  assert.equal(q.chrome.data['l:1'].title, 'Loft');
  assert.equal(session.data.wipeUndo, undefined);
});

test('R6-168: nach 10 Sekunden bietet ein neu geöffnetes Popup nichts mehr an und verwirft die Kopie', { skip }, async () => {
  const session = sessionMock();
  session.data.wipeUndo = { snap: { 'l:1': { id: '1' } }, until: Date.now() - 1 };
  const p = popup({}, { session });
  await ready(p);
  await until(() => !session.data.wipeUndo);
  assert.equal(undoButton(p), undefined);
});
