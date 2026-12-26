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
