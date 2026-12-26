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
  for (const f of ['i18n.js', 'strings.js', 'cards-strings.js', 'cards.js']) w.eval(read(f));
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
