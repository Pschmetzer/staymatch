// Holt Verwaltungsgrenzen bei Nominatim und schreibt sie nach scripts/boundaries.json (R5-153).
// Aufruf: node scripts/fetch-boundaries.mjs paris=R7444 [stadt=Rrelation ...]
// Danach ohne neuen Abruf anwenden: node scripts/prefetch-cities.mjs --reprocess paris
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const OUT = new URL('boundaries.json', import.meta.url);
const UA = 'StayMatch-prefetch (+https://github.com/Pschmetzer/staymatch)';

// GeoJSON Polygon/MultiPolygon → flache Liste von Ringen aus [lon, lat] mit 5 Nachkommastellen
export function ringsOf(geo) {
  const polys = geo?.type === 'Polygon' ? [geo.coordinates] : geo?.type === 'MultiPolygon' ? geo.coordinates : null;
  if (!polys) throw new Error('keine Fläche: ' + (geo?.type || 'leer'));
  return polys.flat().map(ring => ring.map(p => p.map(x => +x.toFixed(5))));
}

async function main(args) {
  const want = args.map(a => a.match(/^([a-z-]+)=R(\d+)$/));
  if (!want.length || want.some(m => !m)) throw new Error('Aufruf: node scripts/fetch-boundaries.mjs stadt=R123 …');
  const all = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
  const url = 'https://nominatim.openstreetmap.org/lookup?format=json&polygon_geojson=1&polygon_threshold=0.0003&osm_ids='
    + want.map(m => 'R' + m[2]).join(',');
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`nominatim.openstreetmap.org: ${r.status}`);
  const hits = await r.json();
  for (const [, key, id] of want) {
    const hit = hits.find(h => String(h.osm_id) === id);
    if (!hit) throw new Error(`${key}: Relation ${id} nicht gefunden`);
    all[key] = { relation: +id, name: hit.display_name, rings: ringsOf(hit.geojson) };
    console.log(key, hit.display_name, all[key].rings.map(x => x.length).join('+'), 'Punkte');
  }
  await writeFile(OUT, JSON.stringify(all) + '\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
