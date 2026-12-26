// R7-710: fremde Unterkunft von Hand merken (manual.js, Popup, Import).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./helpers/dom.js');
const M = require('../extension/manual.js');
require('../extension/import.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

test('manualEntry: 20-stellige Kennung je Adresse, Gesamtpreis wird auf die Nacht umgerechnet, Unvollständiges abgelehnt', () => {
  const url = 'https://ferien.example/haus/7';
  assert.match(M.manualId(url), /^99\d{18}$/);
  assert.equal(M.manualId(url), M.manualId(url + '#bilder'));
  assert.notEqual(M.manualId(url), M.manualId(url + '8'));
  const e = M.manualEntry(null, { url, title: 'Haus', price: '700', total: true, nights: '7' }, 5);
  assert.equal(e.pricePerNight, 100); assert.equal(e.stayTotal, 700); assert.equal(e.vote, 1); assert.equal(e.manual, true);
  assert.equal(M.manualEntry(null, { url, title: 'Haus', price: '700', total: true }), null);
  assert.equal(M.manualEntry(null, { url, title: '', price: '1' }), null);
  assert.equal(M.manualEntry(null, { url: 'javascript:alert(1)', title: 'x', price: '1' }), null);
});

test('Import: von Hand gemerkte Einträge behalten ihre Adresse, javascript: nicht', () => {
  const I = globalThis.StayMatchImport;
  const file = url => JSON.stringify({ format: I.FORMAT, version: 1, listings: { a: { id: M.manualId('x'), title: 'Haus', manual: true, url } } });
  const only = t => I.parseImport(t, { isRoomUrl: () => false }).entries[0];
  assert.equal(only(file('https://ferien.example/7')).url, 'https://ferien.example/7');
  assert.equal(only(file('javascript:alert(1)')).url, undefined);
});

test('Popup: auf fremder Seite „Hier merken“, der Eintrag erscheint unter „Gefällt mir“ mit seinem Link', { skip }, async () => {
  const html = fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
  const dom = new D.JSDOM(html, { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window, chrome = D.chromeMock({}); w.chrome = chrome; D.track(w);
  chrome.tabs = { query: async () => [{ url: 'https://ferien.example/haus/7', title: 'Haus am See' }] };
  for (const f of ['core.js', 'rank.js', 'import.js', 'manual.js', 'popup.js']) w.eval(D.src(f));
  const $ = id => w.document.getElementById(id);
  await D.until(() => !$('keepHere').hidden);
  assert.equal($('keepTitle').value, 'Haus am See');
  $('keepOpen').click();
  $('keepPrice').value = '90';
  $('keepForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await D.until(() => /Gemerkt/.test($('keepInfo').textContent));
  const saved = Object.values(chrome.data).find(v => v?.manual);
  assert.equal(saved.pricePerNight, 90);
  w.document.querySelector('[data-tab="liked"]').click();
  assert.equal(w.document.querySelector('#list a.item').getAttribute('href'), 'https://ferien.example/haus/7');
});
