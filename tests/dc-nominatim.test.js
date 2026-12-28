// IDEEN 166: Nominatim-Regeln im Browser (höchstens 1 Anfrage pro Sekunde, Ergebnisse zwischenspeichern)
const test = require('node:test');
const assert = require('node:assert/strict');
let dom = null;
try { dom = require('./helpers/app-dom.js'); require('jsdom'); } catch { dom = null; }

const boot = times => dom.bootApp({ fetch: async u => {
  if (!u.includes('nominatim')) return undefined;
  times.push(Date.now());
  return u.includes('kaputt') ? { ok: false, status: 429, json: async () => [] } : { ok: true, status: 200, json: async () => [] };
} });
async function ask(w, term) {
  const $ = id => w.document.getElementById(id);
  $('city').value = term;
  $('f').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await dom.until(() => !$('go').disabled && $('errMsg').textContent);
}

test('zwei Ortssuchen liegen mindestens eine Sekunde auseinander', { skip: !dom }, async () => {
  const times = [], w = boot(times);
  await ask(w, 'Nirgendwo A');
  await ask(w, 'Nirgendwo B');
  await dom.until(() => times.length === 2);
  assert.ok(times[1] - times[0] >= 1000, `Abstand ${times[1] - times[0]} ms`);
  w.close();
});

test('dieselbe Eingabe fragt nicht erneut, ein Fehlerstatus wird nicht gemerkt', { skip: !dom }, async () => {
  const times = [], w = boot(times);
  await ask(w, 'Nirgendwo A');
  await ask(w, 'Nirgendwo A');
  await dom.tick(1300);
  assert.equal(times.length, 1);
  await ask(w, 'kaputt');
  await dom.until(() => times.length === 2);
  await dom.tick(1200);
  await ask(w, 'kaputt');
  await dom.until(() => times.length === 3);
  w.close();
});
