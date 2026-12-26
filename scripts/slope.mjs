// Hangneigung je Viertel aus Höhendaten (I-649). Quelle: Terrain Tiles (AWS Open Data) im SRTM-Format „skadi“,
// in Europa aus SRTM und EU-DEM. Wird beim Vorabladen der Städte gerechnet, die App fragt keine Höhendaten ab.
// Aufruf für die vorhandenen Dateien ohne neuen Abruf: node scripts/slope.mjs [stadt ...]
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { expand, serialize } from './city-data.mjs';

const C = createRequire(import.meta.url)('../shared/core.js');
const BASE = 'https://elevation-tiles-prod.s3.amazonaws.com/skadi';
export const SLOPE_RADIUS = 500; // Umkreis um den Viertelpunkt in Metern
const STEP = 90; // Abstand der Stützpunkte: kürzer würden Hausdächer (Oberflächenmodell) als Steigung zählen
const M_LAT = 111320;

export const tileName = (lat, lon) => {
  const y = Math.floor(lat), x = Math.floor(lon), p = (n, w) => String(Math.abs(n)).padStart(w, '0');
  return `${y < 0 ? 'S' : 'N'}${p(y, 2)}${x < 0 ? 'W' : 'E'}${p(x, 3)}`;
};
// HGT: quadratisches Raster aus Int16 (big endian), Zeile 0 = Norden; -32768 = keine Daten
export function hgtSampler(tiles) {
  const at = (lat, lon) => {
    const t = tiles.get(tileName(lat, lon));
    if (!t) return null;
    const n = Math.round(Math.sqrt(t.length / 2)) - 1;
    const row = Math.round((Math.floor(lat) + 1 - lat) * n), col = Math.round((lon - Math.floor(lon)) * n);
    const v = t.readInt16BE((row * (n + 1) + col) * 2);
    return v === -32768 ? null : v;
  };
  // Mittel aus 3 × 3 Werten glättet Rauschen und einzelne Gebäude
  return (lat, lon) => {
    let s = 0, k = 0;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const v = at(lat + y / 3600, lon + x / 3600); if (v !== null) { s += v; k++; } }
    return k ? s / k : null;
  };
}
// Typische Steigung im Umkreis in Prozent (Median über ein Raster von Stützpunkten), null ohne Daten
export function slopePercent(elev, at, radius = SLOPE_RADIUS) {
  const dLat = STEP / M_LAT, dLon = STEP / (M_LAT * Math.cos(at.lat * Math.PI / 180)), n = Math.floor(radius / STEP), out = [];
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    if (Math.hypot(x, y) * STEP > radius) continue;
    const lat = at.lat + y * dLat, lon = at.lon + x * dLon;
    const w = elev(lat, lon - dLon / 2), e = elev(lat, lon + dLon / 2), s = elev(lat - dLat / 2, lon), no = elev(lat + dLat / 2, lon);
    if (w === null || e === null || s === null || no === null) continue;
    out.push(100 * Math.hypot(e - w, no - s) / STEP);
  }
  if (!out.length) return null;
  out.sort((a, b) => a - b);
  return out[out.length >> 1];
}

// Spalte slope je Viertelzeile: 1 + Prozent (0 hieße „leer“), höchstens 41. Rein und wiederholbar.
export function applySlopes(fields, rows, elev) {
  const all = fields.includes('slope') ? [...fields] : [...fields, 'slope'];
  const iS = all.indexOf('slope'), iP = all.indexOf('place'), iN = all.indexOf('name');
  return { fields: all, rows: rows.map(r => {
    const c = all.map((f, i) => r[i] ?? '');
    if (!C.PLACE_TYPES.includes(c[iP]) || !c[iN]) return c;
    const p = slopePercent(elev, { lat: +c[0], lon: +c[1] });
    c[iS] = p === null ? '' : 1 + Math.round(Math.min(40, p));
    return c;
  }) };
}

// Kacheln für die Fläche laden (Zwischenspeicher im Temp-Ordner, nie im Repo)
export async function loadElevation(bbox) {
  const [s, w, n, e] = bbox, tiles = new Map(), dir = path.join(tmpdir(), 'staymatch-hgt');
  await mkdir(dir, { recursive: true });
  for (let lat = Math.floor(s - 0.01); lat <= Math.floor(n + 0.01); lat++) for (let lon = Math.floor(w - 0.01); lon <= Math.floor(e + 0.01); lon++) {
    const name = tileName(lat, lon), file = path.join(dir, `${name}.hgt.gz`);
    let gz = await readFile(file).catch(() => null);
    if (!gz) {
      const res = await fetch(`${BASE}/${name.slice(0, 3)}/${name}.hgt.gz`, { signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`Höhendaten ${name}: ${res.status}`);
      gz = Buffer.from(await res.arrayBuffer());
      await writeFile(file, gz);
    }
    tiles.set(name, gunzipSync(gz));
  }
  return hgtSampler(tiles);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = new URL('../web/data/', import.meta.url), names = process.argv.slice(2);
  for (const f of (await readdir(dir)).filter(f => f.endsWith('.json') && f !== 'index.json' && (!names.length || names.includes(f.slice(0, -5))))) {
    const d = expand(JSON.parse(await readFile(new URL(f, dir), 'utf8')));
    const { fields, rows } = applySlopes(d.fields, d.rows, await loadElevation(d.bbox));
    await writeFile(new URL(f, dir), serialize({ ...d, fields, rows }));
    console.log(f, 'ok');
  }
}
