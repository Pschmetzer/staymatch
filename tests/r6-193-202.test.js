// R6-193 bis R6-202: Datenbereinigung und Gruppenwertung
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const row = (lat, lon, tags) => ({ lat: String(lat), lon: String(lon), ...tags });
const hood = (lat, lon, name) => row(lat, lon, { place: 'neighbourhood', name });

test('R6-193: Themenbereiche eines Freizeitparks sind keine Viertel', () => {
  const park = row(40.41148, -3.74973, { tourism: 'theme_park', name: 'Park' });
  const inside = [hood(40.40994, -3.75207, 'Nickelodeon Land'), hood(40.41178, -3.75152, 'Naturaleza'), hood(40.41263, -3.74891, 'Maquinismo')];
  const names = tags => SM.buildData(tags).areas.map(a => a.name);
  assert.deepEqual(names([park, ...inside, hood(40.43, -3.75, 'Echt')]), ['Echt']);
  assert.equal(names([park, ...inside.slice(0, 2)]).length, 2, 'zwei Viertel neben einem Park bleiben');
  assert.equal(names([row(40.41148, -3.74973, { tourism: 'zoo' }), ...inside]).length, 3, 'Zoo: Viertel bleiben');
});
