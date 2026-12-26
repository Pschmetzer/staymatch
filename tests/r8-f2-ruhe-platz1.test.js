// R8-F2: Auf dem Stand der mitgelieferten Städtedaten darf „Ruhigste Lage“ nie mit einem lauten Viertel beginnen.
// Gemessen wird an den rohen Zählungen (Bars und Clubs im Umkreis), nicht an den normalisierten Werten, aus denen quietScore rechnet.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const DIR = path.join(__dirname, '..', 'web', 'data');
const cities = fs.readdirSync(DIR).filter(f => f.endsWith('.json') && f !== 'index.json').sort();
const loud = a => a.counts.party + (a.counts.clubs || 0);

test('Städtedaten sind da', () => assert.ok(cities.length >= 10));

for (const file of cities) {
  test(`Ruhe-Platz 1 ist nicht das lauteste Viertel: ${file}`, () => {
    const d = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));
    const centre = { lat: d.center[0], lon: d.center[1] };
    const { areas, raw } = C.splitRows(C.fileTags(d), SM.categoriesOf, centre);
    SM.scoreAreas(areas, SM.dedupePois(raw));
    SM.annotateCentre(areas, centre, C.RADIUS.area);
    for (const a of areas) a.group = { total: 0 };
    const first = SM.sortAreas(areas, 'quiet')[0];
    const counts = areas.map(loud).sort((x, y) => x - y);
    const max = counts[counts.length - 1], median = counts[Math.floor(counts.length / 2)];
    assert.ok(loud(first) < max, `${first.name} ist mit ${max} Bars und Clubs das lauteste Viertel`);
    assert.ok(loud(first) <= median, `${first.name}: ${loud(first)} Bars und Clubs, Median der Stadt ${median}`);
  });
}
