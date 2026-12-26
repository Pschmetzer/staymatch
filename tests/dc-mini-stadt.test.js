// Goldener Test: Mini-Stadt mit 5 Vierteln, Wertung und Reihenfolge von der Ortsliste an (dc-task:3522358558)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

// Fünf Viertel im Abstand von rund 2,8 km, damit sich die Umkreise nicht berühren. Orte je Viertel: [Kategorie, Anzahl]
const CITY = {
  Mitte: { party: 20, chill: 20 }, // beides: alle zufrieden
  Kiez: { party: 10, chill: 10 }, // beides, halb so viel
  Ausgehmeile: { party: 40 }, // nur Bars: eine Person geht leer aus
  Parkviertel: { chill: 15 }, // nur Parks, und weniger davon als die Ausgehmeile Bars hat
  Gewerbe: {}, // nichts
};
function build() {
  const areas = Object.keys(CITY).map((name, i) => ({ name, lat: 50 + i * 0.025, lon: 10 }));
  const pois = areas.flatMap(a => Object.entries(CITY[a.name]).flatMap(([cat, n]) =>
    Array.from({ length: n }, (_, i) => ({ cat, lat: a.lat + (i % 5) * 0.0004, lon: a.lon + Math.floor(i / 5) * 0.0004 }))));
  return SM.scoreAreas(areas, pois);
}

const PEOPLE = [{ name: 'Alex', w: { party: 1 } }, { name: 'Sam', w: { chill: 1 } }];
const rank = fairness => {
  const areas = build();
  for (const a of areas) a.group = SM.groupScore(a.norm, PEOPLE, fairness);
  return SM.sortAreas(areas, 'fair');
};

test('Mini-Stadt: faire Reihenfolge der 5 Viertel für eine Party- und eine Ruhe-Person', () => {
  const out = rank(0.6);
  assert.deepEqual(out.map(a => a.name), ['Mitte', 'Kiez', 'Ausgehmeile', 'Parkviertel', 'Gewerbe']);
  const totals = out.map(a => a.group.total);
  assert.equal(new Set(totals).size, 5, 'keine Gleichstände: die Reihenfolge hängt nicht vom Sortieren ab: ' + totals);
});
