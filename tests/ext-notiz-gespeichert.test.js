// IDEEN 723: „Gespeichert ✓“ kurz nach dem Sichern der Notiz.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
if (D.JSDOM) test.after(D.closeAll);

const LD = '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":120}}</script>';
const open = async chrome => {
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', body: LD, chrome, test: { noteDelay: 5, savedShow: 80 } });
  const root = () => D.shadow(p.doc, 'sm-room');
  assert.ok(await D.until(() => root()?.querySelector('#sm-note')));
  const type = v => { const n = root().querySelector('#sm-note'); n.value = v; n.oninput(); };
  return { p, type, mark: () => root().querySelector('[data-note-saved]').textContent };
};

test('Notiz getippt: nach dem Speichern kurz „Gespeichert ✓“, dann wieder leer', { skip }, async () => {
  const chrome = D.chromeMock();
  const { type, mark } = await open(chrome);
  assert.equal(mark(), '');
  type('Balkon gut');
  assert.equal(mark(), '');
  assert.ok(await D.until(() => mark() === 'Gespeichert ✓'));
  assert.equal(chrome.data['l:4242'].note, 'Balkon gut');
  assert.ok(await D.until(() => mark() === ''));
});

test('Speichern scheitert: keine Bestätigung', { skip }, async () => {
  const chrome = D.chromeMock();
  const { type, mark } = await open(chrome);
  chrome.storage.local.set = async () => { throw new Error('QUOTA_BYTES'); };
  type('x');
  await D.sleep(60);
  assert.equal(mark(), '');
});
