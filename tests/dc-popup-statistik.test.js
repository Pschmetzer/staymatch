// Popup: Bilanz-Zeile „angesehen, 👍, Ø Preis je Nacht“. Synthetische Daten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

function popup(data) {
  const chrome = D.chromeMock(data);
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window; w.chrome = chrome; D.track(w);
  w.eval(D.src('core.js')); w.eval(D.src('rank.js')); w.eval(D.src('import.js')); w.eval(D.src('popup.js'));
  return w.document;
}
const stay = (id, extra) => ({ schema: 2, id, title: 'Test ' + id, pricePerNight: 100, currency: '€', lastSeen: 1, ...extra });

test('Popup-Bilanz: nur Angesehenes zählt, Durchschnitt je Währung', { skip }, async () => {
  const doc = popup({
    'l:1': stay('1', { vote: 1 }), 'l:2': stay('2', { pricePerNight: 165 }), 'l:3': stay('3', { pricePerNight: 80, currency: '$' }),
    'l:4': stay('4', { pricePerNight: 999, visits: 0 }), 'l:5': stay('5', { pricePerNight: undefined }),
  });
  await D.until(() => doc.getElementById('totals').textContent);
  assert.match(doc.getElementById('totals').textContent, /^4 angesehen, 1 👍, Ø 133\s€\/Nacht, Ø 80\s\$\/Nacht$/);
});

test('Popup-Bilanz: ohne Verlauf keine Zeile', { skip }, async () => {
  const doc = popup({});
  await D.until(() => doc.getElementById('list').children.length);
  assert.equal(doc.getElementById('totals').textContent, '');
});

test('Popup-Bilanz: „EUR“ zählt wie „€“, fremde Währungsnamen brechen nichts', { skip }, async () => {
  const doc = popup({ 'l:1': stay('1'), 'l:2': stay('2', { pricePerNight: 200, currency: 'EUR' }), 'l:3': stay('3', { pricePerNight: 50, currency: 'toString' }) });
  await D.until(() => doc.getElementById('totals').textContent);
  assert.match(doc.getElementById('totals').textContent, /^3 angesehen, 0 👍, Ø 150\s€\/Nacht, Ø 50\s\S+\/Nacht$/);
});
