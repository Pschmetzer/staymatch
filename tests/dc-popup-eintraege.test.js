// IDEEN 727, 730, 732, 733: einzelner Eintrag, Notiz, Speicherverbrauch und Preislinie im Popup (jsdom).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { chromeMock, until } = D;
test.after(D.closeAll);

const entry = (id, more = {}) => ({ id, title: 'Loft ' + id, url: 'https://www.airbnb.de/rooms/' + id, lastSeen: 1000 + +id, ...more });
function popup(data, patch = c => c) {
  const chrome = patch(chromeMock(data));
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window; w.chrome = chrome; D.track(w);
  for (const f of ['core.js', 'rank.js', 'hints.js', 'extras.js', 'import.js', 'popup.js']) w.eval(D.src(f));
  return { w, chrome, doc: w.document };
}
async function history(data, patch) {
  const p = popup(data, patch);
  await until(() => p.doc.getElementById('list').children.length);
  p.doc.getElementById('tab-all').click();
  return p;
}

test('727: einen Eintrag löschen lässt die anderen stehen, Rückgängig holt ihn zurück', { skip }, async () => {
  const { doc, chrome } = await history({ 'l:1': entry('1', { note: 'bleibt' }), 'l:2': entry('2') });
  const del = doc.querySelector('[data-del="1"]');
  assert.equal(del.getAttribute('aria-label'), '„Loft 1“ löschen');
  del.click();
  await until(() => doc.querySelector('[data-undo]'));
  assert.ok(!('l:1' in chrome.data) && 'l:2' in chrome.data);
  assert.match(doc.getElementById('list').textContent, /1 Eintrag gelöscht/);
  assert.equal(doc.activeElement, doc.querySelector('[data-undo]'));
  doc.querySelector('[data-undo]').click();
  await until(() => chrome.data['l:1']);
  assert.equal(chrome.data['l:1'].note, 'bleibt');
});

test('730: Notiz bearbeiten speichert nur die Notiz; Esc verwirft, leer entfernt sie', { skip }, async () => {
  const { w, doc, chrome } = await history({ 'l:1': entry('1', { note: 'alt', tags: ['Pool'] }) });
  doc.querySelector('[data-note="1"]').click();
  let area = doc.getElementById('noteEdit');
  assert.equal(area.value, 'alt');
  assert.equal(doc.activeElement, area);
  area.value = 'verworfen'; area.oninput();
  const esc = new w.KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
  area.onkeydown(esc);
  assert.ok(esc.defaultPrevented);
  assert.equal(doc.getElementById('noteEdit'), null);
  assert.equal(chrome.data['l:1'].note, 'alt');
  doc.querySelector('[data-note="1"]').click();
  area = doc.getElementById('noteEdit'); area.value = ' Balkon zur Straße 🌿 '; area.oninput();
  doc.querySelector('.noteedit button').click();
  await until(() => chrome.data['l:1'].note === 'Balkon zur Straße 🌿');
  assert.deepEqual(chrome.data['l:1'].tags, ['Pool']);
  await until(() => !doc.getElementById('noteEdit'));
  doc.querySelector('[data-note="1"]').click();
  area = doc.getElementById('noteEdit'); area.value = ''; area.oninput();
  doc.querySelector('.noteedit button').click();
  await until(() => !('note' in chrome.data['l:1']));
  assert.ok(!('note' in chrome.data['l:1']));
});

test('732: „Was ist gespeichert?“ nennt den belegten Speicher, auch wenn der Browser ihn nicht meldet', { skip }, async () => {
  const measured = popup({}, c => { Object.assign(c.storage.local, { getBytesInUse: async () => 2621440, QUOTA_BYTES: 10485760 }); return c; });
  measured.doc.getElementById('dataInfo').click();
  await until(() => measured.doc.getElementById('dataOut').children.length);
  assert.equal(measured.doc.getElementById('dataOut').firstChild.textContent, 'Belegter Speicher: 2,5 MB von 10 MB (25 %)');
  const mute = popup({});
  mute.doc.getElementById('dataInfo').click();
  await until(() => mute.doc.getElementById('dataOut').children.length);
  assert.match(mute.doc.getElementById('dataOut').firstChild.textContent, /verrät ihn nicht/);
});

test('733: Preislinie nur für dieselbe Reise und erst ab zwei Preisen', { skip }, async () => {
  const at = (t, p, ci = '2026-05-01') => ({ t, p, c: '€', ci, n: 4 });
  const { doc } = await history({
    'l:1': entry('1', { priceHistory: [at(1, 300, '2026-07-01'), at(2, 80), at(3, 110), at(4, 95)] }),
    'l:2': entry('2', { priceHistory: [at(1, 80, '2026-07-01'), at(2, 90)] }),
    'l:3': entry('3'),
  });
  const lines = doc.querySelectorAll('#list svg.spark');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].getAttribute('role'), 'img');
  assert.match(lines[0].getAttribute('aria-label'), /3 Preise, von 80 € auf 95 € \(tiefster 80 €, höchster 110 €\)/);
  assert.equal(lines[0].querySelector('polyline').getAttribute('points').split(' ').length, 3);
});
