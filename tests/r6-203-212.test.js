// R6-203 bis R6-212: Gruppe, Scoring, Favoriten, Teilen-Link
const test = require('node:test');
const assert = require('node:assert');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const norm = o => ({ ...Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, 0])), ...o });
const who = (name, type, extra) => ({ name, type, ...extra });

test('R6-203: ab 10 Personen zählen die zwei schwächsten, darunter die eine', () => {
  const party = who('Tom', 'x', { w: { party: 1 } }), chill = who('A', 'x', { w: { chill: 1 } });
  const n = norm({ chill: 1 }); // Tom 0, alle anderen 100
  const nine = SM.groupScore(n, [party, ...Array(8).fill(chill)], 1);
  assert.equal(nine.total, 0);
  const ten = SM.groupScore(n, [party, ...Array(9).fill(chill)], 1);
  assert.equal(ten.total, 50);
  assert.equal(ten.min, 0, 'min bleibt der wirklich schwächste Wert (Begründungstexte)');
});
