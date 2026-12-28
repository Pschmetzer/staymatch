// R7-426: App, Widget und Städtevergleich lesen Vorab-Dateien nur in einem bekannten Format (Feld v)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('fromFile: bekannte Versionen lesen, neuere ablehnen', () => {
  const file = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'data', 'salzburg.json'), 'utf8'));
  assert.equal(file.v, C.FILE_VERSION);
  assert.ok(SM.fromFile(file).rows.length > 0);
  assert.throws(() => SM.fromFile({ ...file, v: C.FILE_VERSION + 1 }), /Datenversion/);
  assert.ok(SM.fromFile({ t: 1, city: 'x', bbox: [1, 1, 2, 2], fields: ['lat', 'lon'], rows: [] }), 'Zeilenformat ohne v bleibt lesbar');
});
