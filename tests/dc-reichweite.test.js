// IDEEN 423: Radius je Typ (Party läuft weiter zur Bar, Chill will den Park vor der Tür).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const at = (lat, lon, cat) => ({ lat, lon, cat });
const north = m => 41.4 + m / 111320;
const many = (m, cat, n) => Array.from({ length: n }, () => at(north(m), 2.16, cat));
const score = (areas, type, extra = {}) => areas.map(a => SM.groupScore(a.norm, [{ name: 'A', type, ...extra }]).total);

test('Bars in 1,2 km zählen für Party, für andere Typen nicht', () => {
  const areas = [{ lat: 41.4, lon: 2.16 }];
  SM.scoreAreas(areas, many(1200, 'party', 30), 800);
  assert.equal(areas[0].norm.party, 0);
  assert.ok(areas[0].reach.party > 0.4, String(areas[0].reach.party));
  assert.ok(score(areas, 'party')[0] > 15);
  assert.equal(score(areas, 'foodie')[0], 0);
});

test('Park in 600 m zählt für Chill nicht als „vor der Tür“, eigene Regler bleiben wie sie sind', () => {
  const areas = [{ lat: 41.4, lon: 2.16 }, { lat: 41.5, lon: 2.16 }];
  SM.scoreAreas(areas, [...many(100, 'chill', 8), ...Array.from({ length: 8 }, () => at(41.5 + 600 / 111320, 2.16, 'chill'))], 800);
  const [near, far] = score(areas, 'chill');
  assert.ok(near - far > 30, `${near} ${far}`);
  const w = SM.PRESETS.chill.w;
  const [n2, f2] = score(areas, 'chill', { custom: w });
  assert.ok(n2 - f2 < near - far, 'ohne Typ-Radius kleinerer Abstand');
  const parts = SM.breakdown(areas[0].norm, w, near, { type: 'chill' });
  assert.equal(parts.reduce((x, p) => x + p.pts, 0), near, 'Aufschlüsselung passt zur Wertung');
});

// IDEEN 424: auch live geladene Städte (opening_hours statt Spalte late) gewichten lange geöffnete Bars höher.
test('Bar bis 2 Uhr zählt mehr als eine, die um 22 Uhr schließt', () => {
  const sum = opening_hours => {
    const areas = [{ lat: 41.4, lon: 2.16 }];
    SM.scoreAreas(areas, many(100, 'party', 4).map(p => ({ ...p, tags: { opening_hours } })), 800);
    return areas[0].sums.party;
  };
  // spät geöffnet zählt 1,5; mit bekannten Öffnungszeiten, aber früh zu, zählt der Eintrag als gepflegt 1,25
  assert.ok(Math.abs(sum('Mo-Su 18:00-02:00') - 1.5 / 1.25 * sum('Mo-Su 10:00-22:00')) < 1e-9);
});

// IDEEN 426: „Locals“ wertet den Hotspot (viel Sehenswertes, kaum Alltagsläden) ab.
test('Hotspot-Abzug trifft nur Locals und steht in der Aufschlüsselung', () => {
  const norm = { party: 0.5, chill: 0.8, sights: 1, food: 0.8, transit: 0.5, daily: 0.1, clubs: 0 };
  const local = { ...norm, daily: 0.9 };
  const p = { name: 'A', type: 'locals' };
  const g = SM.groupScore(norm, [p]).total;
  assert.ok(SM.groupScore(local, [p]).total - g > 25);
  const parts = SM.breakdown(norm, SM.PRESETS.locals.w, g, p);
  assert.equal(parts.find(x => x.key === 'hotspot').pts < -15, true);
  assert.equal(parts.reduce((x, y) => x + y.pts, 0), g);
  assert.equal(SM.breakdown(norm, SM.PRESETS.foodie.w, 50, { type: 'foodie' }).some(x => x.key === 'hotspot'), false);
  assert.deepEqual(SM.parseGroup('Ana Locals').map(x => x.type), ['locals']);
});
