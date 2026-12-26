// Backlog IDEEN 634–643: Gewichtung von Personen und Orten im Viertel-Finder
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('IDEEN 634: „vielleicht dabei“ zählt halb, im Schnitt und beim Unzufriedensten', () => {
  assert.equal(SM.cleanPerson({ name: 'A', type: 'party', times: 0.5 }).times, 0.5);
  assert.equal(SM.cleanPerson({ name: 'A', type: 'party', times: 0.7 }).times, undefined);
  const sure = [{}, {}], maybe = [{}, { times: 0.5 }];
  assert.equal(SM.lowScore([80, 20], sure), 20);
  assert.equal(SM.lowScore([80, 20], maybe), 50);
  assert.equal(SM.lowScore([80, 20], [{ times: 0.5 }, { times: 0.5 }]), 20); // nur Unsichere: wie gewohnt
  const norm = Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, k === 'party' ? 1 : 0]));
  const a = { name: 'A', type: 'party' }, b = { name: 'B', type: 'chill' };
  assert.ok(SM.groupScore(norm, [a, { ...b, times: 0.5 }]).total > SM.groupScore(norm, [a, b]).total);
});
