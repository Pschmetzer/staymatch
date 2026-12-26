// Nr. 200: Selbsttest-Seite, lokale Fehlerliste, Ersatz-Selektoren.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

function selftest(data) {
  const html = fs.readFileSync(D.EXT + '/selftest.html', 'utf8').replace(/<script[^>]*><\/script>/g, '');
  const dom = new D.JSDOM(html, { runScripts: 'outside-only', url: 'chrome-extension://x/selftest.html' });
  const w = dom.window, chrome = D.chromeMock(data); w.chrome = chrome; D.track(w); D.polyfillInnerText(w);
  for (const f of ['core.js', 'parse.js', 'selftest.js']) w.eval(D.src(f));
  return { doc: w.document, chrome };
}

test('Selbsttest: Beispielseite wird in allen Feldern gelesen, leere Zustände sind benannt', { skip }, async () => {
  const { doc } = selftest({});
  await D.until(() => doc.querySelector('#errors li'));
  assert.equal(doc.querySelectorAll('#sample li').length, 5);
  assert.equal(doc.querySelectorAll('#sample li.bad').length, 0, doc.getElementById('sample').textContent);
  assert.match(doc.getElementById('live').textContent, /Noch keine Seite gelesen/);
  assert.match(doc.getElementById('errors').textContent, /Keine Fehler/);
  assert.equal(doc.getElementById('clear').hidden, true);
});

test('Selbsttest: Zahlen und Fehler anzeigen und leeren', { skip }, async () => {
  const { doc, chrome } = selftest({ pageQuality: { at: 1, n: 4, price: 0, stars: 4, beds: 1, coords: 0 }, errorLog: [{ at: 1, where: 'room', msg: 'kaputt', n: 2 }] });
  await D.until(() => doc.querySelector('#errors li'));
  assert.equal(doc.querySelectorAll('#live li.bad').length, 1, 'Sterne nie gelesen');
  assert.match(doc.getElementById('errors').textContent, /room · kaputt \(2×\)/);
  doc.getElementById('clear').click();
  await D.until(() => !chrome.data.errorLog && /Keine Fehler/.test(doc.getElementById('errors').textContent));
  assert.equal(chrome.data.errorLog, undefined);
});

test('logError: nur lokal, ohne Adressen und lange Nummern, höchstens 20', { skip }, async () => {
  const { w, chrome } = D.makePage({ body: '' });
  const C = w.StayMatchContent;
  C.logError('room', new Error('Fehler bei https://www.airbnb.de/rooms/12345678 und 999999'));
  await D.until(() => chrome.data.errorLog);
  assert.equal(chrome.data.errorLog[0].msg, 'Fehler bei … und #');
  for (let i = 0; i < 30; i++) C.logError('search', 'x' + i);
  await D.until(() => chrome.data.errorLog.at(-1).msg === 'x29');
  assert.equal(chrome.data.errorLog.length, 20);
});

test('Ersatz-Selektor: Abschnitt nur unter data-plugin-in-point-id wird gefunden', { skip }, () => {
  const { w, doc } = D.makePage({ body: '<div data-plugin-in-point-id="DESCRIPTION_DEFAULT">Text</div>' });
  assert.ok(!w.StayMatchParse.roomDiagnose(doc).missing.includes('description'));
});
