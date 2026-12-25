// R7-546/548/549/550/551/552/553: Sicherheit, Gastgeber und Lage auf der Unterkunftsseite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const { StayMatchExtras: X } = globalThis;

test('R7-546 Kamera/Lärmsensor: sichtbar, mit Party in der Gruppe als Warnung, auch aus dem Sicherheits-Abschnitt', () => {
  const x = X.roomExtras({ safety: 'Außenkameras auf dem Grundstück\nLärm-Dezibel-Messgerät' });
  const calm = X.roomNotes(x, {});
  assert.deepEqual(calm.show, ['Laut Inserat: Außenkamera und Lärmsensor']);
  assert.deepEqual(calm.warn.filter(w => /Kamera/.test(w)), []);
  const party = X.roomNotes(x, { partyPeople: 1 });
  assert.ok(party.warn.includes('Party in der Gruppe: laut Inserat Außenkamera und Lärmsensor'));
  assert.deepEqual(party.show, []);
  assert.deepEqual(X.roomNotes(X.roomExtras({ rules: 'Keine Außenkameras' }), {}).show, []);
});
