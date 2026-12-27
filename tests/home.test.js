// IDEEN 787: Vergleich mit Vierteln der eigenen Stadt.
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../web/app-home.js');
const data = require('../web/twins.json');

test('Rang in der eigenen Stadt: unabhängig davon, wie groß die Stadt ist', () => {
  const small = [[1, 1, 1, 1, 1, 1, 1], [2, 2, 2, 2, 2, 2, 2], [3, 3, 3, 3, 3, 3, 3]];
  const big = small.map(p => p.map(x => x * 100));
  assert.deepEqual(H.rankOf(small[2], small), H.rankOf(big[2], big));
  assert.equal(H.rankGap(H.rankOf(small[0], small), H.rankOf(small[0], small)), 0);
});

test('Zwilling: das Viertel mit demselben Charakter, sonst keins', () => {
  const city = { name: 'Heimat', areas: [['Kneipenkiez', 40, 30, 2, 5, 9, 1, 3], ['Parkidyll', 1, 2, 40, 1, 1, 0, 1], ['Mitte', 10, 12, 10, 30, 30, 12, 9]] };
  const profiles = city.areas.map(([, ...v]) => v);
  assert.equal(H.twinOf(H.rankOf(profiles[1], profiles), city).name, 'Parkidyll');
  assert.equal(H.twinOf(H.rankOf(profiles[0], profiles), city).name, 'Kneipenkiez');
  assert.equal(H.twinOf([1, 1, 1, 1, 1, 1, 1], { name: 'x', areas: [['A', 1, 1, 1, 1, 1, 1, 1], ['B', 1, 1, 1, 1, 1, 1, 1]] }), null);
});

test('Echte Daten: Gràcia findet in Berlin ein ähnliches Viertel', () => {
  const bcn = data.cities.barcelona.areas, gracia = bcn.find(([n]) => /Gr[aà]cia/.test(n));
  assert.ok(gracia, 'Gràcia fehlt in twins.json');
  const [name, ...profile] = gracia;
  const twin = H.twinOf(H.rankOf(profile, bcn.map(([, ...v]) => v)), data.cities.berlin);
  assert.ok(twin && twin.name, name);
  console.log(`${name} ist wie ${twin.name} (${twin.d.toFixed(3)})`);
});

test('Heimat-Eichung: Gewichte aus dem Lieblingsviertel, als eigene Regler gültig', () => {
  require('../web/scoring.js');
  const SM = globalThis.StayMatch;
  const kiez = [40, 30, 2, 5, 9, 1, 3], park = [1, 2, 40, 1, 1, 0, 1], mid = [10, 12, 10, 30, 30, 12, 9];
  const city = [kiez, park, mid];
  const bars = H.weightsFrom(kiez, city), calm = H.weightsFrom(park, city);
  assert.ok(bars.party > 0.5 && !(bars.chill > 0));
  assert.ok(calm.chill > 0.5 && calm.party === -0.5);
  const clean = SM.cleanWeights(calm);
  assert.equal(clean.party, -0.5); assert.equal(clean.clubs, -0.5); assert.equal(clean.chill, calm.chill);
  // Ein Viertel ganz ohne Überdurchschnitt liefert trotzdem ein Profil
  const weak = H.weightsFrom([1, 0, 0, 0, 0, 0, 0], [[1, 0, 0, 0, 0, 0, 0], kiez, mid]);
  assert.ok(Object.values(weak).some(x => x > 0), JSON.stringify(weak));
});
