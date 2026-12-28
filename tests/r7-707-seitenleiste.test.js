// R7-707: Seitenleiste (sidepanel.html/js); solange sie offen ist, pausiert das Panel auf der Seite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

function sidepanel(data) {
  const html = fs.readFileSync(path.join(D.EXT, 'sidepanel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
  const dom = new D.JSDOM(html, { runScripts: 'outside-only', url: 'chrome-extension://x/sidepanel.html' });
  const w = dom.window, chrome = D.chromeMock(data); w.chrome = chrome; D.track(w);
  w.eval(D.src('core.js')); w.eval(D.src('sidepanel.js'));
  return { w, doc: w.document, chrome };
}
const last = { at: 1, nights: 4, top: [{ id: '111', title: 'Loft <b>x</b>', kind: 'Wohnung', score: 88, why: ['gut'], warn: ['laut'], totalPrice: 400, isTotal: true, currency: '€', url: 'https://www.airbnb.de/rooms/111', src: { gut: 'finder' } }] };

test('Manifest: side_panel zeigt auf eine vorhandene Seite', () => {
  const m = JSON.parse(D.src('manifest.json'));
  assert.ok(fs.existsSync(path.join(D.EXT, m.side_panel.default_path)));
  assert.ok(m.permissions.includes('sidePanel'));
});

test('Leiste: leerer Zustand, Karte mit Quellen-Symbol, 👍 speichert ohne Besuch', { skip }, async () => {
  const empty = sidepanel({});
  await D.until(() => /Airbnb-Suche/.test(empty.doc.getElementById('meta').textContent));
  const { doc, chrome } = sidepanel({ lastSearch: last });
  await D.until(() => doc.querySelector('article'));
  assert.equal(doc.querySelector('h2 a').textContent, 'Loft <b>x</b>');
  assert.equal(doc.querySelector('li .src').getAttribute('data-src'), 'finder');
  doc.querySelector('[data-vote="111:1"]').click();
  await D.until(() => doc.querySelector('[data-vote="111:1"]').getAttribute('aria-pressed') === 'true');
  assert.equal(chrome.data['l:111'].vote, 1);
  assert.equal(chrome.data['l:111'].visits, 0);
  assert.equal(chrome.data['l:111'].pricePerNight, 100);
});

test('Suchseite: offene Leiste blendet das Panel aus, „zusätzlich zeigen“ holt es zurück', { skip }, async () => {
  const chrome = D.chromeMock({ sideOpen: true });
  const { doc } = D.makePage({ body: D.searchBody(), chrome });
  const host = () => doc.getElementById('sm-search');
  await D.until(() => host()?.style.display === 'none', 3000);
  assert.equal(host().style.display, 'none');
  await chrome.storage.local.set({ settings: { sideKeepPanel: true } });
  await D.until(() => host().style.display === '');
  assert.equal(host().style.display, '');
  await chrome.storage.local.set({ settings: {}, sideOpen: false });
  assert.equal(host().style.display, '');
});
