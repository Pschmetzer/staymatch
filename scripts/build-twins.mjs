// Viertel-Profile der vorab geladenen Städte für „Günstigere ähnliche Stadt“ (IDEEN 818) → web/twins.json.
// Aufruf: node scripts/build-twins.mjs [--check]. Nach neuen Städtedaten neu ausführen.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SM = require('../web/core.js') && (require('../web/scoring.js'), globalThis.StayMatch);
const P = require('../web/plan.js');
const C = require('../web/core.js');
const root = new URL('../web/', import.meta.url);
const read = f => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
const MIN_PLACES = 30; // dünn erfasste Viertel taugen nicht als Vorbild

const cities = {};
for (const file of [...new Set(Object.values(read('data/index.json')))].sort()) {
  const { geo, rows } = SM.fromFile(read(`data/${file}`));
  const { areas, pois } = SM.buildData(rows);
  SM.scoreAreas(areas, pois, C.RADIUS.area);
  const list = areas.filter(a => Object.values(a.counts).reduce((x, y) => x + y, 0) >= MIN_PLACES && SM.distM(a, geo) <= C.MAX_AREA_DIST);
  cities[file.replace('.json', '')] = { name: geo.name, price: SM.cityPriceIndex(geo), areas: list.map(a => [a.name, ...P.profileOf(a.counts)]) };
}
const text = JSON.stringify({ cats: P.TWIN_CATS, attribution: '© OpenStreetMap-Mitwirkende (ODbL)', cities }) + '\n';
const out = new URL('twins.json', root);
if (process.argv.includes('--check')) {
  if (!existsSync(out) || readFileSync(out, 'utf8') !== text) { console.error('web/twins.json veraltet (node scripts/build-twins.mjs)'); process.exit(1); }
  console.log('web/twins.json aktuell');
} else {
  writeFileSync(out, text);
  console.log(`web/twins.json: ${Object.keys(cities).length} Städte, ${text.length} Bytes`);
}
