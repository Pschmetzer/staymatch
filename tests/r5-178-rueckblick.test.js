// R5-178: Rückblick nach der Reise im Popup, lokal gespeichert, speist das Geschmacksprofil.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { chromeMock, until } = D;
require('../extension/core.js');
require('../extension/rank.js');
require('../extension/import.js');
const R = globalThis.StayMatchRank, I = globalThis.StayMatchImport;
test.after(D.closeAll);

function popup(data) {
  const chrome = chromeMock(data);
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window; w.chrome = chrome; D.track(w);
  for (const f of ['core.js', 'rank.js', 'extras.js', 'import.js', 'popup.js']) w.eval(D.src(f));
  return { chrome, $: id => w.document.getElementById(id) };
}
const past = { at: 1, checkin: '2020-05-01', checkout: '2020-05-05', score: 87 };
const item = (id, booked) => ({ id, title: 'Loft ' + id, url: `https://www.airbnb.de/rooms/${id}`, locality: 'Gràcia', booked });

test('Frage nur nach der Abreise; Antwort wird gespeichert, danach ist sie weg', { skip }, async () => {
  const p = popup({ 'l:1': item('1', past), 'l:2': item('2', { at: 1, checkin: '2999-01-01', checkout: '2999-01-05' }) });
  await until(() => !p.$('retro').hidden);
  assert.match(p.$('retro').textContent, /Loft 1\. Stimmte der Passt-Wert 87\?/);
  p.$('retro').querySelector('[data-fit="1"]').click();
  await until(() => p.$('retro').hidden);
  assert.equal(p.chrome.data['l:1'].retro.fit, 1);
  assert.equal(p.chrome.data['l:1'].retro.score, 87);
  assert.match(p.$('retroInfo').textContent, /lokal gespeichert/);
});

test('Ohne vergangene Buchung bleibt der Rückblick ausgeblendet', { skip }, async () => {
  const p = popup({ 'l:1': item('1') });
  await until(() => p.$('list').children.length);
  assert.equal(p.$('retro').hidden, true);
});

test('Geschmacksprofil: Rückblick wiegt mehr als die Stimme davor, „teils“ ändert nichts', () => {
  const base = { locality: 'Gràcia', rating: 4.8 };
  assert.equal(R.buildTaste([{ ...base, retro: { fit: 1 } }]).likedCount, 1);
  assert.equal(R.buildTaste([{ ...base, vote: 1, retro: { fit: -1 } }]), null);
  assert.equal(R.buildTaste([{ ...base, vote: 1, retro: { fit: 0 } }]).likedCount, 1);
});

test('Import: nur gültige Antworten; der Teilen-Export lässt sie weg', () => {
  const parse = retro => I.parseImport(JSON.stringify({ listings: { 1: { id: '1', retro } } })).entries[0].retro;
  assert.deepEqual(parse({ fit: -1, at: 5, x: 1 }), { fit: -1, at: 5 });
  assert.equal(parse({ fit: 7 }), undefined);
  assert.equal(I.sanitizeListings({ 1: { id: '1', retro: { fit: 1 } } })['1'].retro, undefined);
});
