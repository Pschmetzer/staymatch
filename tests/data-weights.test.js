// Gewichte stehen in shared/weights.json; core.js wird daraus erzeugt
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const C = require('../shared/core.js');
const weights = require('../shared/weights.json');

test('jeder Reisetyp und „Ruhig“ hat genau die Kategorien aus CATEGORIES', () => {
  assert.deepEqual(Object.keys(weights).sort(), [...Object.keys(C.PRESETS), 'quiet'].sort());
  for (const [type, w] of Object.entries(weights)) assert.deepEqual(Object.keys(w).sort(), Object.keys(C.CATEGORIES).sort(), type);
});

test('core.js rechnet mit den Werten aus der Datei, die Kopien sind aktuell', () => {
  for (const [type, v] of Object.entries(C.PRESETS)) assert.deepEqual(v.w, weights[type], type);
  assert.deepEqual(C.QUIET_W, weights.quiet);
  execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'sync-core.mjs'), '--check']);
});
