// Moodboard und Steckbrief (IDEEN 795, 796): cards.html
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);
const read = f => fs.readFileSync(path.join(D.EXT, f), 'utf8');

function page(store) {
  const w = new D.JSDOM(read('cards.html'), { runScripts: 'outside-only', url: 'chrome-extension://abc/cards.html' }).window;
  D.track(w);
  const saved = [], blobs = [];
  w.URL.createObjectURL = b => { blobs.push(b); return 'blob:x'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { saved.push(this.download); };
  w.chrome = D.chromeMock(store);
  for (const f of ['core.js', 'i18n.js', 'strings.js', 'cards-strings.js', 'rank.js', 'hints.js', 'cards.js']) w.eval(read(f));
  const text = blob => new Promise(res => { const r = new w.FileReader(); r.onload = () => res(r.result); r.readAsText(blob); });
  return { w, doc: w.document, saved, blobs, text };
}

test('795: Moodboard enthält nur gelikte Bilder vom Airbnb-CDN, Titel maskiert', { skip }, async () => {
  const p = page({
    'l:1': { id: '1', vote: 1, title: '<img onerror=x> Loft', locality: 'Gràcia', image: 'https://a0.muscache.com/1.jpg?im_w=240', url: 'https://www.airbnb.de/rooms/1?adults=4' },
    'l:2': { id: '2', vote: 1, title: 'Fremd', image: 'https://evil.example/2.jpg' },
    'l:3': { id: '3', title: 'Nur gesehen', image: 'https://a0.muscache.com/3.jpg' },
  });
  await D.until(() => p.doc.getElementById('moodSave').onclick);
  p.doc.getElementById('moodSave').click();
  assert.deepEqual(p.saved, ['staymatch-moodboard.html']);
  const html = await p.text(p.blobs[0]);
  assert.match(html, /a0\.muscache\.com\/1\.jpg\?im_w=720/);
  assert.match(html, /&lt;img onerror=x&gt; Loft · Gràcia/);
  assert.match(html, /href="https:\/\/www\.airbnb\.de\/rooms\/1"/);
  assert.doesNotMatch(html, /evil\.example|3\.jpg/);
  assert.match(html, /default-src 'none'/);
});

test('795: ohne 👍 nur ein Hinweis', { skip }, async () => {
  const p = page({});
  await D.until(() => p.doc.getElementById('moodSave').onclick);
  assert.equal(p.doc.getElementById('empty').hidden, false);
  p.doc.getElementById('moodSave').click();
  assert.deepEqual(p.saved, []);
});

test('796: Steckbrief nennt Preis pro Kopf, Betten, Viertel-Wert und Warnungen', { skip }, async () => {
  const p = page({
    'l:7': { id: '7', vote: 1, title: 'Loft', locality: 'Gràcia', pricePerNight: 200, currency: '€', beds: 4, bedrooms: 2, lat: 41.4, lon: 2.16, scamSignals: ['Zahlung außerhalb'] },
    'l:8': { id: '8', vote: -1, title: 'Abgelehnt' },
    lastSearch: { people: 4, nights: 3, top: [{ id: '7', stay: 720, warn: ['⚠️ Wenig Bewertungen'] }] },
    trip: { nights: 3, people: ['a', 'b', 'c', 'd'], areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 82 }] },
  });
  const drawn = [];
  const ctx = { fillRect() {}, measureText: s => ({ width: String(s).length * 16 }), fillText: s => drawn.push(String(s)) };
  p.w.HTMLCanvasElement.prototype.getContext = () => ctx;
  p.w.HTMLCanvasElement.prototype.toBlob = cb => cb(new p.w.Blob(['x'], { type: 'image/png' }));
  await D.until(() => p.doc.querySelector('[data-card="7"]'));
  assert.equal(p.doc.querySelector('[data-card="8"]'), null, 'abgelehnte Unterkünfte fehlen');
  p.doc.querySelector('[data-card="7"]').click();
  await D.until(() => p.saved.length);
  assert.deepEqual(p.saved, ['staymatch-7.png']);
  const all = drawn.join('\n');
  for (const want of [/180.€ pro Kopf/, /720.€ gesamt/, /Betten: 4 · Schlafzimmer: 2/, /Viertel Gràcia: 82\/100/, /• Wenig Bewertungen/, /• Zahlung außerhalb/]) assert.match(all, want);
});
