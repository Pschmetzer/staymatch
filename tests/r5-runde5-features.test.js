// Runde 5 (R5-158 bis R5-165): Rechnungen in insights.js und scoring.js, Anzeige in app-more.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const I = require('../web/insights.js');
const SM = globalThis.StayMatch;

const area = (name, scores, extra = {}) => ({ name, group: { scores }, ...extra });

test('Gewicht ×2 zählt im Schnitt wie zwei gleiche Personen, das Minimum bleibt', () => {
  const norm = { party: 1, chill: 0 };
  const A = { name: 'A', w: { party: 1 } }, B = { name: 'B', w: { chill: 1 } };
  const twice = SM.groupScore(norm, [{ ...A, times: 2 }, B], 0.5), dup = SM.groupScore(norm, [A, A, B], 0.5);
  assert.equal(twice.total, dup.total);
  assert.equal(twice.avg, dup.avg);
  assert.equal(twice.min, 0);
});

test('Gewicht übersteht Bereinigen und Teilen-Link, Unsinn fällt weg', () => {
  assert.equal(SM.cleanPerson({ name: 'A', times: 2 }).times, 2);
  for (const times of [1, 9, '2', -1]) assert.equal(SM.cleanPerson({ name: 'A', times }).times, undefined);
  const link = SM.shareEncode({ fairness: 0.6, people: [{ name: 'A', type: 'chill', times: 3 }, { name: 'B', type: 'party' }] });
  assert.deepEqual(SM.shareDecode(link).people.map(p => p.times), [3, undefined]);
});

test('Fairness-Streifen: Bänder lückenlos, Wechsel an der richtigen Stelle', () => {
  const ppl = [{ name: 'A' }, { name: 'B' }];
  const spread = area('Schnitt', [100, 40]), even = area('Gerecht', [60, 60]); // Schnitt 70/60, Minimum 40/60
  const bands = I.fairnessBands([spread, even], ppl);
  assert.deepEqual(bands.map(b => [b.area.name, b.from, b.to]), [['Schnitt', 0, 30], ['Gerecht', 40, 100]]);
  assert.deepEqual(I.fairnessBands([spread], [ppl[0]]), []);
});
