// Eigenschafts-Test: der Gruppenwert liegt immer zwischen Minimum und Maximum der Personen (dc-task:2348686856)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

// feste Zufallsfolge, damit Fehlschläge reproduzierbar sind
let seed = 987654;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const cats = Object.keys(SM.CATEGORIES);
const person = () => ({ w: Object.fromEntries(cats.map(k => [k, Math.round((rnd() * 2 - 1) * 10) / 10])), times: 1 + Math.floor(rnd() * 3) });

test('groupScore: total liegt zwischen der unzufriedensten und der zufriedensten Person', () => {
  for (let i = 0; i < 3000; i++) {
    const norm = Object.fromEntries(cats.map(k => [k, rnd()]));
    const people = Array.from({ length: 1 + Math.floor(rnd() * 14) }, person); // auch große Gruppen (ab 10 anders gerechnet)
    const fairness = [0, 0.6, 1, rnd()][i % 4];
    const g = SM.groupScore(norm, people, fairness);
    assert.ok(g.total >= Math.min(...g.scores) && g.total <= Math.max(...g.scores), JSON.stringify({ i, fairness, total: g.total, scores: g.scores }));
  }
});
