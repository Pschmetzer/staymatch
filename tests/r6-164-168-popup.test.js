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
