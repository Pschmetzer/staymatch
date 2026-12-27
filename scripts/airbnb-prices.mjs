// €/€€/€€€-Stufen je Viertel aus echten Preisen (B12): Inside Airbnb, https://insideairbnb.com/get-the-data/ (CC BY 4.0).
// Aufruf: node scripts/airbnb-prices.mjs <stadt> <listings.csv[.gz]> --date JJJJ-MM-TT [--currency EUR]
// <stadt> ist der Dateiname in web/data/ (z. B. barcelona). Schreibt nur Mediane je Viertel nach web/price-data.js, keine Inserate.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const C = createRequire(import.meta.url)('../shared/core.js');
export const MIN_LISTINGS = 20; // darunter bleibt das Viertel bei der Schätzung
export const MIN_AREAS = 6; // weniger Viertel mit Preisen: Drittel wären Zufall

// CSV mit Anführungszeichen; Beschreibungen in der großen listings.csv gehen über mehrere Zeilen
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

// Nur ganze Unterkünfte mit Preis („$1,234.00“ oder „1234“; das „$“ steht dort auch bei anderen Währungen)
export function listings(text) {
  const [head, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  const col = n => head.indexOf(n), lat = col('latitude'), lon = col('longitude'), price = col('price'), type = col('room_type');
  if (lat < 0 || lon < 0 || price < 0) throw new Error('Spalten latitude, longitude und price fehlen');
  return rows.filter(r => type < 0 || r[type] === 'Entire home/apt')
    .map(r => ({ lat: +r[lat], lon: +r[lon], price: +String(r[price] || '').replace(/[^0-9.]/g, '') }))
    .filter(x => x.lat && x.lon && x.price > 0);
}

const median = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Je Viertel [lat, lon, Stufe, Median, Anzahl]; die Stufe ist das Drittel unter den Vierteln derselben Stadt
export function areaPrices(areas, list, radius = C.RADIUS.area) {
  const priced = areas.map(a => {
    const near = list.filter(x => Math.abs(x.lat - a.lat) < 0.01 && C.distM(a, x) <= radius).map(x => x.price);
    return near.length >= MIN_LISTINGS ? { a, m: Math.round(median(near)), n: near.length } : null;
  }).filter(Boolean);
  if (priced.length < MIN_AREAS) return [];
  const sorted = priced.map(p => p.m).sort((a, b) => a - b), cut = q => sorted[Math.ceil(sorted.length * q) - 1];
  const low = cut(1 / 3), mid = cut(2 / 3);
  return priced.map(p => [+p.a.lat.toFixed(5), +p.a.lon.toFixed(5), p.m <= low ? 1 : p.m <= mid ? 2 : 3, p.m, p.n]);
}

const HEAD = '// GENERIERT von scripts/airbnb-prices.mjs – nicht bearbeiten. Quelle: Inside Airbnb (insideairbnb.com), CC BY 4.0.\nwindow.StayMatchPrices = ';
export const serialize = data => HEAD + JSON.stringify(data) + ';\n';
export const deserialize = text => JSON.parse(text.slice(text.indexOf('window.StayMatchPrices = ') + 25).replace(/;\s*$/, ''));

function main(args) {
  const opt = n => { const i = args.indexOf('--' + n); return i < 0 ? '' : args.splice(i, 2)[1]; };
  const date = opt('date'), currency = opt('currency') || 'EUR', out = opt('out') || join(root, 'web/price-data.js');
  const [city, file] = args;
  if (!city || !file || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Aufruf: node scripts/airbnb-prices.mjs <stadt> <listings.csv[.gz]> --date JJJJ-MM-TT [--currency EUR]');
  const raw = readFileSync(resolve(file));
  const text = (raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString('utf8');
  const areas = C.fileTags(JSON.parse(readFileSync(join(root, 'web/data', city + '.json'), 'utf8')))
    .filter(C.isArea).map(t => ({ lat: +t.lat, lon: +t.lon }));
  const rows = areaPrices(areas, listings(text));
  if (!rows.length) throw new Error(`${city}: weniger als ${MIN_AREAS} Viertel mit ${MIN_LISTINGS} Inseraten, nichts geschrieben`);
  const data = existsSync(out) ? deserialize(readFileSync(out, 'utf8')) : { cities: {} };
  data.cities[city] = { date, currency, areas: rows };
  writeFileSync(out, serialize(data));
  console.log(`${city}: ${rows.length} von ${areas.length} Vierteln mit Preis → ${out}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
