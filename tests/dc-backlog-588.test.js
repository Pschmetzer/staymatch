// Backlog 588: das Plugin wird auch erkannt, wenn bridge.js lange nach dem Start der App läuft
const test = require('node:test');
const assert = require('node:assert');
const { bootApp, search, tick, hasDom } = require('./helpers/app-dom');

test('588: spät gesetztes Plugin-Merkmal zeigt „Plugin verbunden“', { skip: !hasDom }, async () => {
  const w = bootApp();
  await search(w, 'Barcelona');
  const hint = w.document.getElementById('extHint');
  await tick(900);
  assert.doesNotMatch(hint.textContent, /Plugin verbunden/);
  w.document.documentElement.dataset.staymatchExtension = '1'; // wie bridge.js
  await tick(20);
  assert.match(hint.textContent, /Plugin verbunden/);
});
