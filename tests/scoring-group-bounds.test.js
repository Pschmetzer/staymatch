// IDEEN 749: Der Gruppenwert liegt immer zwischen dem Wert der unzufriedensten und der zufriedensten Person.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

let seed = 749; // feste Zufallsfolge, damit Fehlschläge reproduzierbar sind
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = list => list[Math.floor(rnd() * list.length)];
const cats = Object.keys(SM.CATEGORIES), types = Object.keys(SM.PRESETS);

const norm = () => Object.fromEntries(cats.map(k => [k, rnd()]));
function person() {
  const p = rnd() < 0.5 ? { type: pick(types) } : { custom: Object.fromEntries(cats.map(k => [k, Math.round((rnd() * 2 - 1) * 10) / 10])) };
  if (rnd() < 0.3) p.times = pick([2, 3]); // Gewicht pro Person
  if (rnd() < 0.2) p.soft = [pick(cats)];
  return p;
}

test('Gruppenwert liegt immer zwischen Minimum und Maximum der Personen', () => {
  for (let i = 0; i < 5000; i++) {
    const n = norm(), people = Array.from({ length: 1 + Math.floor(rnd() * 14) }, person), fairness = rnd();
    const g = SM.groupScore(n, people, fairness);
    const lo = Math.min(...g.scores), hi = Math.max(...g.scores);
    assert.equal(g.scores.length, people.length);
    assert.ok(g.total >= lo && g.total <= hi, `Fall ${i}: ${g.total} nicht in [${lo}, ${hi}], fairness ${fairness}, Personen ${JSON.stringify(people)}`);
    assert.ok(g.avg >= lo && g.avg <= hi);
    assert.equal(g.min, lo);
  }
});

test('Gruppenwert an den Reglerenden: ganz fair = Minimum (kleine Gruppe), ganz Schnitt = Durchschnitt', () => {
  for (let i = 0; i < 500; i++) {
    const n = norm(), people = Array.from({ length: 2 + Math.floor(rnd() * 5) }, person);
    assert.equal(SM.groupScore(n, people, 1).total, SM.groupScore(n, people, 1).min);
    const g = SM.groupScore(n, people, 0);
    assert.equal(g.total, g.avg);
  }
});
