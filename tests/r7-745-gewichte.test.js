// R7-745: Gewichte ändern sich nur angekündigt (CONTRIBUTING.md), und das Vorher/Nachher-Skript verändert nichts.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

test('R7-745 WEIGHTS entspricht dem angekündigten Stand', () => {
  assert.deepEqual({ ...R.WEIGHTS }, { area: 0.3, rating: 0.2, price: 0.2, wishes: 0.2, beds: 0.12, taste: 0.10 },
    'Gewichte geändert: erst öffentlich vorschlagen (CONTRIBUTING.md „Gewichte ändern“), dann CHANGELOG, danach diesen Stand anpassen');
});

test('R7-745 weights-compare: Vorher/Nachher ohne Nebenwirkung, unbekannte Namen abgelehnt', async () => {
  const { compare } = await import('../scripts/weights-compare.mjs');
  const old = { ...R.WEIGHTS };
  assert.ok(compare({}).every(r => r.before === r.after && Number.isFinite(r.before)));
  assert.ok(compare({ area: 0.6 }).some(r => r.before !== r.after));
  assert.deepEqual({ ...R.WEIGHTS }, old);
  assert.throws(() => compare({ foo: 1 }), /Unbekanntes Gewicht/);
  assert.throws(() => compare({ area: NaN }), /Zahl ab 0/);
});
