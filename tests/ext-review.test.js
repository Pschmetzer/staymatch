// Bewertungs-Helfer (IDEEN 803): review.html
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);
const read = f => fs.readFileSync(path.join(D.EXT, f), 'utf8');

function page(store) {
  const w = new D.JSDOM(read('review.html'), { runScripts: 'outside-only', url: 'chrome-extension://abc/review.html' }).window;
  D.track(w);
  w.chrome = D.chromeMock(store);
  for (const f of ['core.js', 'i18n.js', 'strings.js', 'review.js']) w.eval(read(f));
  const $ = id => w.document.getElementById(id);
  const make = () => $('form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  return { w, $, make };
}
const store = {
  'l:1': { id: '1', title: 'Loft', booked: true, note: '👍 Lage passt\n⚠️ Lärm prüfen\nBett war nicht sauber\nTürcode 4711\n+ Balkon', lastSeen: 2 },
  'l:2': { id: '2', title: 'Ohne Notiz', lastSeen: 9 },
};

test('803: nur eingeteilte Zeilen kommen in den Entwurf, Vormerkungen und Unklares nicht', { skip }, async () => {
  const p = page(store);
  await D.until(() => p.$('copy').onclick);
  assert.equal(p.$('stay').options.length, 1, 'ohne Notiz und nicht gebucht: fehlt');
  p.$('overall').value = '4';
  p.make();
  assert.equal(p.$('draft').value, 'Wir waren gerne hier. Gut gefallen hat uns: Lage passt; Balkon. Nicht so gut: Bett war nicht sauber.');
});

test('803: Einteilung von Hand, englischer Rahmen, „$“ im Text bleibt stehen', { skip }, async () => {
  const p = page({ 'l:1': { id: '1', note: 'Kaffee für $5 & $& gut' } });
  await D.until(() => p.$('copy').onclick);
  p.$('lang').value = 'en';
  p.$('again').checked = true;
  p.make();
  assert.equal(p.$('draft').value, 'What we liked: Kaffee für $5 & $& gut. We would book again.');
  const sel = p.$('lines').querySelector('select');
  sel.value = 'skip';
  sel.onchange();
  p.$('again').checked = false;
  p.make();
  assert.equal(p.$('draft').value, '');
  assert.match(p.$('info').textContent, /Noch nichts drin/);
});

test('803: ohne Notizen nur ein Hinweis', { skip }, async () => {
  const p = page({});
  await D.until(() => !p.$('empty').hidden);
  assert.equal(p.$('form').hidden, true);
});
