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

test('R6-204: „ohne Tom“ sieht auch Viertel, die nur Toms Veto ausschließt', () => {
  const counts = party => ({ party, chill: 0 });
  const quiet = { name: 'Ruhig', norm: norm({ sights: 0.6 }), counts: counts(0) };
  const bars = { name: 'Bars', norm: norm({ sights: 1, party: 1 }), counts: counts(100) };
  const ppl = [who('Lena', 'sights'), who('Tom', 'sights', { veto: ['party'] })];
  const out = SM.whatIfWithout([quiet, bars], ppl, 0.6, quiet);
  assert.deepEqual(out.map(x => [x.name, x.area]), [['Tom', 'Bars']]);
});

test('R6-205: „Beste Wahl für {Typ}“ nur für Personen, die den Typ noch haben', () => {
  const area = (name, total, scores) => ({ name, group: { total, scores }, nearest: {}, norm: norm({}) });
  const ranked = [area('A', 90, [50, 50]), area('B', 40, [90, 10])];
  const texts = ppl => SM.awards(ranked, ppl)[1].join(' ');
  assert.match(texts([who('a', 'party'), who('b', 'chill')]), /Party/);
  assert.match(texts([who('a', 'party'), who('b', 'chill', { custom: { food: 1 } })]), /Party/);
  assert.doesNotMatch(texts([who('a', 'party', { custom: { food: 1 } }), who('b', 'chill')]), /Party/);
  assert.doesNotMatch(texts([who('a', 'party', { type2: 'sights' }), who('b', 'chill')]), /Party/);
  assert.match(texts([who('a', SM.typePerson('quiet').type, SM.typePerson('quiet')), who('b', 'party')]), /Ruhig/);
});

test('R6-206: ÖPNV-Wert folgt der Entfernung zur nächsten Station, nicht der Anzahl', () => {
  const at = m => ({ lat: 48 + m / 111195, lon: 2, cat: 'transit' });
  const score = pois => SM.scoreAreas([{ name: 'x', lat: 48, lon: 2 }], pois)[0].norm.transit;
  assert.equal(score([at(150)]), 1);
  assert.equal(score([at(300)]), 1);
  assert.ok(Math.abs(score(Array(6).fill(at(750))) - 0.5) < 0.01);
  assert.equal(score([at(1300)]), 0);
  assert.equal(score([]), 0);
});
