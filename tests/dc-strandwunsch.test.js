// Wunschort „Strand/Meer“ je Person (IDEEN 431)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const beach = { lat: 40.0, lon: 0.0, cat: 'chill', tags: { natural: 'beach' } };
const mk = (lat, lon) => ({ lat, lon, counts: {}, norm: { party: 1 } });

test('nah am Strand zählt für die Person mit Wunsch mehr', () => {
  const near = mk(40.001, 0), far = mk(40.04, 0);
  SM.annotateSea([near, far], [beach]);
  const wish = { type: 'party', sea: true };
  assert.ok(SM.groupScore(near.norm, [wish]).total > SM.groupScore(far.norm, [wish]).total);
  const plain = { type: 'party' };
  assert.equal(SM.groupScore(near.norm, [plain]).total, SM.groupScore(far.norm, [plain]).total);
});

test('ohne Strand in Reichweite zählt der Wunsch nicht', () => {
  const a = mk(41, 0);
  SM.annotateSea([a], [beach]);
  assert.equal(a.norm.sea, undefined);
  assert.equal(SM.groupScore(a.norm, [{ type: 'party', sea: true }]).total, SM.groupScore(a.norm, [{ type: 'party' }]).total);
});

test('Aufschlüsselung enthält die Strandnähe und ergibt den Wert', () => {
  const a = mk(40.001, 0);
  SM.annotateSea([a], [beach]);
  const p = { type: 'party', sea: true }, score = SM.groupScore(a.norm, [p]).total;
  const parts = SM.breakdown(a.norm, SM.weightsOf(p), score, p);
  assert.ok(parts.some(x => x.key === 'sea' && x.pts > 0));
  assert.equal(parts.reduce((s, x) => s + x.pts, 0), score);
});

test('Wunsch übersteht Speichern und Teilen-Link', () => {
  assert.equal(SM.cleanPerson({ name: 'Mia', type: 'chill', sea: true }).sea, true);
  assert.equal(SM.cleanPerson({ name: 'Mia', type: 'chill', sea: 'ja' }).sea, undefined);
  for (const extra of [{}, { av: '🏄' }]) {
    const link = SM.shareEncode({ people: [{ name: 'Mia', type: 'chill', sea: true, ...extra }, { name: 'Tom', type: 'party' }], wishes: [], favs: [], map: {}, form: {} });
    const back = SM.shareDecode(link);
    assert.deepEqual(back.people.map(p => !!p.sea), [true, false]);
  }
});

test('Teilen-Link trägt Schlafenszeit und Strandwunsch nebeneinander', () => {
  const people = [{ name: 'Mia', type: 'chill', sea: true, bed: 23 }, { name: 'Tom', type: 'party', bed: 0 }, { name: 'Ada', type: 'chill', sea: true }];
  const back = SM.shareDecode(SM.shareEncode({ people, wishes: [], favs: [], map: {}, form: {}, fairness: 0.6 }));
  assert.deepEqual(back.people.map(p => [!!p.sea, p.bed]), [[true, 23], [false, 0], [true, undefined]]);
});
