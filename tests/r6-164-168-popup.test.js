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
