// IDEEN 750: Goldener Test. Eine Mini-Stadt mit 5 Vierteln durch dieselben Funktionen wie die App
// (scoreAreas → groupScore → sortAreas). Ändert sich die Wertung so, dass sich die Reihenfolge dreht, fällt das hier auf.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

// Viertel 3 km auseinander (kein Ort zählt doppelt), Orte im Umkreis von rund 100 m
const CITY = {
  Partymeile: { party: 20, clubs: 8, food: 10, transit: 2 },
  Parkviertel: { chill: 15, food: 4, transit: 1 },
  Altstadt: { sights: 20, arts: 8, food: 12, shop: 4, transit: 2 },
  Mischviertel: { party: 8, clubs: 2, food: 14, chill: 6, sights: 8, arts: 3, shop: 8, transit: 2 },
  Vorort: { food: 1, shop: 1, transit: 1 },
};
function miniCity() {
  const areas = [], pois = [];
  Object.entries(CITY).forEach(([name, counts], i) => {
    const lat = 50 + i * 0.027, lon = 10;
    areas.push({ name, lat, lon });
    for (const [cat, n] of Object.entries(counts)) {
      for (let k = 0; k < n; k++) pois.push({ lat: lat + 0.0001 * (k % 9), lon: lon + 0.0001 * Math.floor(k / 9), cat, tags: {} });
    }
  });
  SM.scoreAreas(areas, pois);
  return areas;
}
function order(people, fairness) {
  const areas = miniCity();
  for (const a of areas) a.group = SM.groupScore(a.norm, people, fairness);
  return SM.sortAreas(areas, 'fair').map(a => a.name);
}

test('Party-Person', () => {
  assert.deepEqual(order([{ type: 'party' }]), ['Partymeile', 'Mischviertel', 'Altstadt', 'Parkviertel', 'Vorort']);
});
test('Ruhe-Person', () => {
  assert.deepEqual(order([{ type: 'chill' }]), ['Parkviertel', 'Mischviertel', 'Altstadt', 'Vorort', 'Partymeile']);
});
test('Gruppe aus Party, Ruhe und Sehenswürdigkeiten: das Mischviertel gewinnt', () => {
  assert.deepEqual(order([{ type: 'party' }, { type: 'chill' }, { type: 'sights' }]), ['Mischviertel', 'Altstadt', 'Parkviertel', 'Partymeile', 'Vorort']);
});
