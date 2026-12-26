// Sortierung „Locals-Tipp“ (IDEEN 507): wenig Sehenswürdigkeiten und abseits des Zentrums, aber gut versorgt.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/i18n.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const area = (name, centerDist, n, noData) => {
  const norm = { daily: 0, transit: 0, food: 0, chill: 0, sights: 0, ...n };
  if (noData) Object.defineProperty(norm, 'noData', { value: noData, enumerable: false });
  return { name, centerDist, norm, group: { total: 50 } };
};
const good = { daily: 0.8, transit: 0.8, food: 0.7, chill: 0.6 };

test('gut versorgt und ruhig vor Touristenmeile und vor Leerraum', () => {
  const list = [area('Altstadt', 200, { ...good, sights: 1 }), area('Feld', 6000, {}), area('Kiez', 3500, { ...good, sights: 0.1 })];
  assert.deepEqual(SM.sortAreas(list, 'local').map(a => a.name), ['Kiez', 'Altstadt', 'Feld']);
});

test('ohne Versorgungsdaten zählt „Alltag“ nicht als null', () => {
  const list = [area('A', 3000, { ...good, daily: 0 }, 'daily'), area('B', 3000, { ...good, daily: 0.5 })];
  assert.equal(SM.sortAreas(list, 'local')[0].name, 'A');
});
