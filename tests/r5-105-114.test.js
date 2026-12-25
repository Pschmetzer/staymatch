// Runde 5, R5-111 bis R5-114 (und das Kennzeichen aus R5-109) im Plugin.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const skip = !D.JSDOM && 'jsdom nicht installiert';
const { makePage, searchBody, chromeMock, shadow, until, sleep } = D;
test.after(D.closeAll);

test('R5-111: zwischen zwei Vierteln wird nach Abstand gewichtet, weit weg zählt der Name nicht', () => {
  const areas = [{ name: 'Mitte', lat: 52.520, lon: 13.400, total: 80 }, { name: 'Wedding', lat: 52.530, lon: 13.400, total: 40 }];
  const mid = R.areaFor({ lat: 52.525, lon: 13.400 }, areas);
  assert.ok(mid.total > 55 && mid.total < 65, String(mid.total));
  const close = R.areaFor({ lat: 52.521, lon: 13.400 }, areas);
  assert.equal(close.name, 'Mitte'); assert.ok(close.total > 70 && close.total < 80, String(close.total));
  assert.equal(R.areaFor({ lat: 48.137, lon: 11.575, locality: 'Mitte' }, areas), null); // München, Berliner Reise
  assert.equal(R.areaFor({ locality: 'Mitte' }, areas).total, 80); // ohne Koordinaten bleibt der Namensabgleich
});
