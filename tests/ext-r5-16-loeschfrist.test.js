// R5-16: optionale Löschfrist für den Verlauf.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/retention.js');
const R = globalThis.StayMatchRetention;
const NOW = Date.UTC(2026, 5, 15);
const ago = m => { const d = new Date(NOW); d.setMonth(d.getMonth() - m); return d.getTime(); };
const all = {
  'l:old': { id: 'old', lastSeen: ago(7) }, 'l:new': { id: 'new', lastSeen: ago(2) },
  'l:liked': { id: 'liked', lastSeen: ago(20), vote: 1 }, 'l:booked': { id: 'booked', lastSeen: ago(20), booked: { at: 1 } },
  'l:nols': { id: 'nols' }, trip: { lastSeen: 1 }, settings: {},
};
test('aus: nichts', () => { for (const m of [undefined, 0, 3, 'x']) assert.deepEqual(R.expiredKeys(all, m, NOW), []); });
test('6 Monate: nur alter Eintrag ohne 👍/Buchung', () => assert.deepEqual(R.expiredKeys(all, 6, NOW), ['l:old']));
test('12 Monate: 7 Monate alt bleibt', () => assert.deepEqual(R.expiredKeys(all, 12, NOW), []));
test('kaputte Eingaben', () => { assert.deepEqual(R.expiredKeys(null, 6, NOW), []); assert.deepEqual(R.expiredKeys({ 'l:x': null, 'l:y': 5 }, 6, NOW), []); });
