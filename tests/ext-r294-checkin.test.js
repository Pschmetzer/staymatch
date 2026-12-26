// IDEEN 294: Check-in-Fenster aus den Hausregeln lesen
const test = require('node:test');
const assert = require('node:assert');
require('../extension/core.js');
require('../extension/i18n.js');
require('../extension/strings.js');
require('../extension/parse.js');
const { checkinWindow } = globalThis.StayMatchParse;

test('294: übliche Schreibweisen deutsch und englisch', () => {
  assert.deepStrictEqual(checkinWindow('Check-in: 15:00 bis 22:00 Uhr'), { from: 900, to: 1320 });
  assert.deepStrictEqual(checkinWindow('Check-in nach 15:00'), { from: 900, to: null });
  assert.deepStrictEqual(checkinWindow('Check-in after 3:00 PM'), { from: 900, to: null });
  assert.deepStrictEqual(checkinWindow('Check-in: 3:00 PM - 1:00 AM'), { from: 900, to: 1500 });
  assert.deepStrictEqual(checkinWindow('Check-in bis 21 Uhr'), { from: null, to: 1260 });
});

test('294: ohne Uhrzeit nichts, Check-out zählt nicht', () => {
  for (const s of ['Self check-in with lockbox', 'Check-in: 2 Personen', 'Check-out bis 11:00', '']) assert.equal(checkinWindow(s), null, s);
});
