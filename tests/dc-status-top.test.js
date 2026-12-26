// Statuszeile: werden nicht alle Viertel gezeigt, steht „Top n von a“ da (statt „a ausgewertet. Die besten:“).
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, search, hasDom } = require('./helpers/app-dom.js');
const skip = !hasDom && 'jsdom fehlt (npm ci --prefix tests)';

test('Statuszeile nennt die Zahl der gezeigten Viertel', { skip }, async () => {
  const w = bootApp();
  await search(w, 'Berlin');
  const shown = w.document.querySelectorAll('#results article').length;
  const m = w.document.getElementById('status').textContent.match(/^Top (\d+) von (\d+) Vierteln für dich \(\d+ Orte ausgewertet\)\./);
  assert.ok(m, w.document.getElementById('status').textContent);
  assert.equal(+m[1], shown);
  assert.ok(+m[2] > shown);
});
