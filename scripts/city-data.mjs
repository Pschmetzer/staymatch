// Format und Aufbereitung der vorab geladenen Städtedaten (web/data/*.json). Reine Funktionen, ohne Netz.
// Genutzt von scripts/prefetch-cities.mjs (neue Abrufe und --reprocess), scripts/check-data.mjs und Tests.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../shared/core.js');

export const VERSION = C.FILE_VERSION; // Feld v: Schema der Datei (2: spaltenweise mit Wörterbuch, R6-305)
export const MIN_ROWS = 200; // darunter gilt eine Antwort als Teilergebnis
export const MIN_SHARE = 0.7; // neue Datei braucht mindestens 70 % der Zeilen der alten (sonst --force)
// 5 Nachkommastellen ≈ 1 m. 4 Stellen wären kleiner, verschmelzen aber unbenannte Orte in dedupePois (8 m) und ändern Wertungen.
export const COORD_DIGITS = 5;
export const BBOX_DIGITS = 6;
export const BBOX_MARGIN = 0.01; // Overpass-Mittelpunkte großer Flächen dürfen so weit über den Rand ragen
export const WIDE_MARGIN = 0.06, RUNWAY_MARGIN = 0.11;
// Zeilen, die auch außerhalb der Suchfläche zählen (siehe overpassQuery in core.js)
export const wideMargin = (fields, r) => (r[fields.indexOf('aeroway')] === 'runway' ? RUNWAY_MARGIN : r[fields.indexOf('highway')] === 'motorway_junction' ? WIDE_MARGIN : null);
export const isWide = (fields, r) => wideMargin(fields, r) !== null;
export const NAME_WARN = 80; // längere Namen brechen in Popups und Stadtseiten um
export const LICENSE = 'ODbL-1.0';
export const ATTRIBUTION = '© OpenStreetMap-Mitwirkende';

const round = (x, d) => +(+x).toFixed(d);

// Hash der Abfrage-Vorlage und Spalten: ändert sich, wenn core.js andere Orte oder Spalten abfragt
export function queryHash() {
  return createHash('sha256').update(C.overpassQuery([0, 0, 0, 0]) + '\n' + C.FIELDS.join(',')).digest('hex').slice(0, 12);
}

// CSV-Anführungszeichen entfernt schon C.parseOverpassCsv; hier nicht noch einmal, sonst ist --reprocess nicht wiederholbar
const cleanName = s => String(s).replace(/\s+/g, ' ').trim();

// Zeilen (Arrays in fields-Reihenfolge) aufbereiten. Gibt { rows, stats } zurück.
// - place nur behalten, wenn es ein echtes Viertel ist (C.PLACE_TYPES); sonst zählt die Zeile über ihre anderen Tags
// - Namen: Rand- und Mehrfach-Leerzeichen weg
// - Koordinaten auf COORD_DIGITS, Punkte außerhalb bbox ± BBOX_MARGIN verwerfen
// - wikidata nur als Merker 1 (die App nutzt nur „hat Wikidata“)
// - Zeilen ohne Viertel und ohne Kategorie verwerfen (zählen nirgends)
export function normalizeRows(fields, rows, bbox) {
  const I = Object.fromEntries(fields.map((f, i) => [f, i]));
  const tagCols = fields.map((f, i) => i).filter(i => i > 1 && !fields[i].startsWith('name') && fields[i] !== 'wikidata');
  const known = new Set([...Object.values(C.CATEGORIES).flatMap(c => c.tags), ...C.EXTRA_TAGS].map(([k, v]) => `${k}=${v}`));
  known.delete('amenity=place_of_worship'); // nicht jede Kapelle: nur bekannte, und Kirchen für den Glocken-Hinweis (R7-629)
  const [s, w, n, e] = bbox, m = BBOX_MARGIN;
  const stats = { in: rows.length, outside: 0, empty: 0, placeCleared: 0, longNames: [] };
  const out = [];
  for (const r0 of rows) {
    if (r0.length !== fields.length) { stats.empty++; continue; }
    const r = r0.map(x => (x == null ? '' : x));
    // Website nur als Merker 1 („gepflegter Eintrag“). Öffnungszeiten von Bars und Restaurants zählen mit, bevor sie unten wegfallen.
    if ('website' in I) r[I.website] = r[I.website] || ('opening_hours' in I && r[I.opening_hours] && ['bar', 'pub', 'biergarten', 'nightclub', 'restaurant', 'fast_food'].includes(r[I.amenity])) ? 1 : '';
    // R7-711: Öffnungszeiten braucht nur die Montags-Warnung (Museen, Galerien, Attraktionen), sonst spart die Datei den Platz
    if ('opening_hours' in I && !/^(museum|gallery|attraction)$/.test(r[I.tourism])) r[I.opening_hours] = '';
    const lat = round(r[0], COORD_DIGITS), lon = round(r[1], COORD_DIGITS);
    const far = wideMargin(fields, r), [my, mx] = far ? [far, far * 1.4] : [m, m]; // R7-626/630: Auffahrten und Startbahnen liegen oft außerhalb
    if (!(lat >= s - my && lat <= n + my && lon >= w - mx && lon <= e + mx)) { stats.outside++; continue; }
    r[0] = lat; r[1] = lon;
    if ('name' in I) r[I.name] = cleanName(r[I.name]);
    // Übersetzte Namen nur behalten, wenn sie etwas anderes sagen (spart Platz)
    for (const f of ['name:de', 'name:en']) if (f in I) { const x = cleanName(r[I[f]]); r[I[f]] = x === r[I.name] ? '' : x; }
    if ('place' in I && r[I.place] && r[I.place] !== 'square' && !C.PLACE_TYPES.includes(r[I.place])) { r[I.place] = ''; stats.placeCleared++; }
    if ('wikidata' in I) r[I.wikidata] = r[I.wikidata] ? 1 : '';
    if ('ref' in I && !(('aeroway' in I) && r[I.aeroway] === 'runway')) r[I.ref] = ''; // R7-630: nur die Bahnnummer wird gelesen
    // R7-712: Öffnungszeiten nur dort, wo die App sie liest (Läden, Restaurants, Märkte): spart Platz
    if ('opening_hours' in I && !r[I.shop] && !['restaurant', 'fast_food', 'marketplace'].includes(r[I.amenity])) r[I.opening_hours] = '';
    if ('highway' in I && !['pedestrian', 'motorway_junction'].includes(r[I.highway])) r[I.highway] = ''; // R7-718: andere highway-Werte liest niemand
    if ('stars' in I && r[I.tourism] !== 'hotel') r[I.stars] = ''; // I-646: nur Hotels
    if ('fee' in I) r[I.fee] = r[I.fee] === 'no' ? 'no' : ''; // R7-722: die App liest nur „kostet nichts“
    if ('playground' in I && !['splash_pad', 'water'].includes(r[I.playground])) r[I.playground] = ''; // R7-724: nur Wasser zählt
    if ('admin_level' in I && !['9', '10'].includes(r[I.admin_level])) r[I.admin_level] = '';
    const isArea = (('place' in I && r[I.place]) || ('admin_level' in I && r[I.admin_level])) && r[I.name];
    const hasCat = tagCols.some(i => fields[i] !== 'place' && r[i] && known.has(`${fields[i]}=${r[i]}`)) || C.isNotableWorship({ amenity: r[I.amenity], wikidata: r[I.wikidata] })
      || (r[I.amenity] === 'place_of_worship' && r[I.religion] === 'christian' && r[I.bells] !== 'no');
    if (!isArea && !hasCat) { stats.empty++; continue; }
    if (r[I.name] && r[I.name].length > NAME_WARN) stats.longNames.push(r[I.name]);
    out.push(r);
  }
  // Reihenfolge bleibt wie von Overpass geliefert: splitRows behält bei doppelten Vierteln die erste Zeile,
  // Sortieren würde Viertel-Orte und Zählungen verschieben (gemessen: bis zu 21 abweichende Top-Einträge je Stadt).
  stats.out = out.length;
  return { rows: out, stats };
}

// Ergänzungen und Filter aus scripts/areas-extra.json (extras = Eintrag der Stadt). Rein und wiederholbar:
// ein zweiter Durchlauf über das Ergebnis ändert nichts. Gibt { rows, stats } zurück.
// - drop: place der passenden Viertel-Zeile leeren (Name, mit lat/lon nur der Eintrag im Umkreis von 600 m; statt name geht match: Regex auf den Namen); bleibt eine Zeile ohne Kategorie, fällt sie danach in normalizeRows heraus
// - maxKm: Viertel weiter als das vom Zentrum der Stadt entfallen (Vororte, die als eigene Gemeinde im Weg stehen)
// - add: fehlende Viertel anhängen, außer ein Viertel gleichen Namens (norm) liegt schon im Umkreis von 800 m (echter OSM-Eintrag gewinnt)
const EXTRA_NEAR = 800, DROP_NEAR = 600;
export function applyAreasExtra(fields, rows, extras, center) {
  const stats = { dropped: 0, far: 0, added: 0 };
  if (!extras) return { rows, stats };
  const I = Object.fromEntries(fields.map((f, i) => [f, i]));
  const at = (r) => ({ lat: +r[0], lon: +r[1] });
  const isArea = r => (C.PLACE_TYPES.includes(r[I.place]) || r[I.admin_level]) && r[I.name]; // Plätze (place=square) sind keine Viertel
  const drops = (extras.drop || []).map(d => ({ n: C.norm(d.name), re: d.match ? new RegExp(d.match, 'iu') : null, p: d.lat != null ? { lat: d.lat, lon: d.lon } : null }));
  const out = rows.map(r => {
    if (!isArea(r)) return r;
    const hit = drops.some(d => (d.re ? d.re.test(r[I.name]) : d.n === C.norm(r[I.name])) && (!d.p || C.distM(d.p, at(r)) < DROP_NEAR))
    const far = !hit && extras.maxKm != null && center && C.distM({ lat: center[0], lon: center[1] }, at(r)) > extras.maxKm * 1000;
    if (!hit && !far) return r;
    if (hit) stats.dropped++; else stats.far++;
    const c = r.slice(); c[I.place] = ''; if ('admin_level' in I) c[I.admin_level] = ''; return c;
  });
  for (const a of extras.add || []) {
    const n = C.norm(a.name);
    if (out.some(r => isArea(r) && C.norm(r[I.name]) === n && C.distM(at(r), a) < EXTRA_NEAR)) continue;
    const r = fields.map(() => ''); r[0] = a.lat; r[1] = a.lon; r[I.place] = a.place || 'neighbourhood'; r[I.name] = a.name;
    out.push(r); stats.added++;
  }
  return { rows: out, stats };
}

// Overpass liefert denselben Ort oft als Knoten und als Fläche: Zeilen mit gleichem Namen und gleichen Tags im Umkreis von
// MERGE_NEAR werden eine (die erste bleibt, „hat Wikidata“ wandert mit). Unbenannte Zeilen bleiben. Nur beim Abruf, damit
// --reprocess vorhandene Dateien und ihre Wertung nicht verändert; ältere Dateien sind nach dem nächsten Datenlauf bereinigt.
const MERGE_NEAR = 30;
export function mergeDuplicates(fields, rows) {
  const iN = fields.indexOf('name'), iW = fields.indexOf('wikidata');
  const seen = new Map(), out = [];
  for (const r of rows) {
    const name = String(r[iN] || '').replace(/\s+/g, ' ').trim();
    if (!name) { out.push(r); continue; }
    const key = JSON.stringify([name, ...r.filter((_, i) => i > 1 && i !== iN && i !== iW)]);
    const same = seen.get(key) || seen.set(key, []).get(key);
    const at = { lat: +r[0], lon: +r[1] };
    const i = same.find(j => C.distM(at, { lat: +out[j][0], lon: +out[j][1] }) < MERGE_NEAR);
    if (i === undefined) { same.push(out.length); out.push(r.slice()); }
    else if (iW >= 0 && r[iW]) out[i][iW] = r[iW];
  }
  return { rows: out, merged: rows.length - out.length };
}

// ---- Verwaltungsgrenze (R5-153): die Box um Paris oder Barcelona enthält auch Umland und Meer. ----
// Welche Städte danach gefiltert werden, steht in scripts/boundaries.json (Stadt → Wikidata-Nummer).
export const BOUNDARY_MARGIN = 1000; // Orte so weit jenseits der Grenze zählen für die Viertel am Rand noch mit (Umkreis 800 m)

export function boundaryQuery(qid) {
  if (!/^Q\d+$/.test(qid)) throw new Error('keine Wikidata-Nummer: ' + qid);
  return `[out:json][timeout:90];rel["boundary"="administrative"]["wikidata"="${qid}"];out geom;`;
}

// Antwort → Teilstücke [a, b] der Grenze (bevorzugt die Gemeinde, admin_level 8). Wirft, wenn die Grenze nicht geschlossen ist:
// eine Teilantwort würde sonst halbe Städte wegschneiden.
export function boundarySegments(elements) {
  const rels = (elements || []).filter(e => e.type === 'relation' && e.members);
  const rel = rels.find(e => e.tags?.admin_level === '8') || rels[0];
  if (!rel) throw new Error('Verwaltungsgrenze nicht gefunden');
  const segs = [], ends = new Map();
  for (const m of rel.members) {
    if (m.type !== 'way' || !['outer', 'inner', ''].includes(m.role || '')) continue;
    const g = m.geometry;
    if (!g || g.length < 2 || g.some(p => !p)) throw new Error('Verwaltungsgrenze unvollständig');
    for (const p of [g[0], g[g.length - 1]]) ends.set(`${p.lat},${p.lon}`, (ends.get(`${p.lat},${p.lon}`) || 0) + 1);
    for (let i = 1; i < g.length; i++) segs.push([g[i - 1], g[i]]);
  }
  if (!segs.length || [...ends.values()].some(n => n % 2)) throw new Error('Verwaltungsgrenze nicht geschlossen');
  return segs;
}

// Strahl nach Osten: ungerade Zahl von Schnittpunkten = innen (Löcher zählen damit als außen)
export function insideBoundary(segs, lat, lon) {
  let inside = false;
  for (const [a, b] of segs)
    if ((a.lat > lat) !== (b.lat > lat) && lon < a.lon + (lat - a.lat) / (b.lat - a.lat) * (b.lon - a.lon)) inside = !inside;
  return inside;
}

function nearBoundary(segs, lat, lon, max) {
  const kx = mLon(lat), ky = mLat;
  return segs.some(([a, b]) => {
    const ax = (a.lon - lon) * kx, ay = (a.lat - lat) * ky, dx = (b.lon - a.lon) * kx, dy = (b.lat - a.lat) * ky;
    const f = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(ax + f * dx, ay + f * dy) <= max;
  });
}

// Viertel nur innerhalb der Grenze; übrige Orte auch bis BOUNDARY_MARGIN davor. clipped = entfernte Zeilen.
export function clipToBoundary(fields, rows, segs) {
  const iP = fields.indexOf('place'), out = [];
  for (const r of rows) {
    const lat = +r[0], lon = +r[1];
    if (insideBoundary(segs, lat, lon)) out.push(r);
    else if (nearBoundary(segs, lat, lon, BOUNDARY_MARGIN)) {
      if (!C.PLACE_TYPES.includes(r[iP])) out.push(r);
      else { const c = r.slice(); c[iP] = ''; out.push(c); }
    }
  }
  return { rows: out, clipped: rows.length - out.length };
}

// Ganze Datei bauen. meta: { t, city, center: [lat, lon], bbox, source, ms, queryHash, extras?, reduced?, boundary?, clip? }
// boundary: Wikidata-Nummer der Grenze (steht in der Datei); clip: ihre Teilstücke (nur beim Abruf)
// reduced: ['unnamedGarden'] lässt unbenannte Gärten weg (meist private Gärten, bis zu 60 % der Zeilen; spart Platz im Brotli-Budget)
export function buildCity(meta, fields, rows) {
  const bbox = meta.bbox.map(x => round(x, BBOX_DIGITS));
  // areas-extra „reduce“ schaltet die Reduktion auch für Städte ein, die früher ohne sie gespeichert wurden (R8-D14)
  const red = new Set([...(meta.reduced || []), ...(meta.extras?.reduce || [])]);
  const reduced = red.size ? [...red] : null;
  const ex = applyAreasExtra(fields, rows, meta.extras, meta.center);
  let src = ex.rows, clipped = 0;
  if (meta.clip) ({ rows: src, clipped } = clipToBoundary(fields, src, meta.clip));
  if (COASTAL.includes(meta.key)) ({ fields, rows: src } = markCoast(fields, src));
  if (reduced && reduced.includes('unnamedGarden')) {
    const iL = fields.indexOf('leisure'), iN = fields.indexOf('name');
    src = src.filter(r => !(r[iL] === 'garden' && !String(r[iN] || '').trim()));
  }
  const { rows: clean, stats } = normalizeRows(fields, src, bbox);
  Object.assign(stats, { extra: ex.stats, clipped });
  // B10: beim Abruf verworfene Zeilen festhalten (meta.dropped = Zahl aus dem Parser); beim Neuaufbereiten bleibt der alte Stand
  const dropped = typeof meta.dropped === 'number' ? { columns: meta.dropped, empty: stats.empty, outside: stats.outside } : meta.dropped;
  const d = {
    v: VERSION, t: meta.t, city: meta.city,
    center: meta.center ? meta.center.map(x => round(x, COORD_DIGITS)) : null,
    bbox, fields: [...fields], license: LICENSE, attribution: ATTRIBUTION,
    source: meta.source || null, ms: meta.ms ?? null, queryHash: meta.queryHash || null,
    ...(reduced ? { reduced } : {}),
    ...(meta.boundary ? { boundary: meta.boundary } : {}),
    ...(dropped ? { dropped } : {}),
    rows: clean,
  };
  return { data: d, stats };
}

// ---- Zusatzdaten (zweite Abfrage, nur beim Vorabladen): Werte, die die CSV-Abfrage nicht liefern kann. ----
// Sie stehen in eigenen Spalten (positive Zahlen, leer = unbekannt); ältere Dateien ohne sie werten wie bisher.
export const EXTRA_COLUMNS = ['area', 'noise', 'late', 'fame', 'coast', 'slope'];
// Küstenstädte unter den Vorab-Städten (Strände zählen dort stärker), auch ohne Küstenlinie aus der zweiten Abfrage
export const COASTAL = ['barcelona', 'malaga', 'palma'];
// Alle Viertelzeilen mit coast = 1 versehen. Wiederholbar.
export function markCoast(fields, rows) {
  const all = fields.includes('coast') ? fields : [...fields, 'coast'];
  const iC = all.indexOf('coast'), iP = all.indexOf('place'), iA = all.indexOf('admin_level');
  return { fields: all, rows: rows.map(r => { const c = all.map((f, i) => r[i] ?? ''); if (c[iP] || c[iA]) c[iC] = 1; return c; }) };
}
const PARK_FILL = 0.6; // grob: Anteil der Bounding-Box, den ein Park füllt
const NOISE_M = 200; // Umkreis um den Viertelpunkt, in dem Straßen und Gleise zählen
const NOISE_FULL = 1000; // so viele Meter Hauptstraße/Gleis im Umkreis = lauteste Stufe (100)
const SITE_M = 300; // eine Baustellenfläche (landuse=construction) im Umkreis zählt wie so viele Meter Straße (I-650)
const mLat = 111320;
const mLon = lat => mLat * Math.cos(lat * Math.PI / 180);

export function enrichQuery(bbox) {
  const b = bbox.map(x => x.toFixed(4)).join(',');
  return `[out:json][timeout:90];
nwr["leisure"~"^(park|garden)$"](${b});out tags bb;
(way["highway"~"^(motorway|trunk|primary)$"]["tunnel"!="yes"](${b});way["railway"="rail"]["tunnel"!="yes"](${b});way["highway"="construction"](${b}););out tags geom;
nwr["landuse"="construction"](${b});out tags center;
nwr["amenity"~"^(bar|pub|biergarten|nightclub)$"]["opening_hours"](${b});out tags center;
way["natural"="coastline"](${b});out tags center 5;`;
}

const midOf = e => e.center ? e.center : e.bounds ? { lat: (e.bounds.minlat + e.bounds.maxlat) / 2, lon: (e.bounds.minlon + e.bounds.maxlon) / 2 } : { lat: e.lat, lon: e.lon };
const posKey = (lat, lon) => `${(+lat).toFixed(4)},${(+lon).toFixed(4)}`;

export const opensLate = C.opensLate; // steht in shared/core.js: die Web-App braucht dieselbe Regel für live geladene Städte
const BAR_AMENITIES = ['bar', 'pub', 'biergarten', 'nightclub'];

// Wikidata-Nummern der Sehenswürdigkeiten und Fotospots (nur im frischen Abruf, die Datei behält davon nur einen Merker)
const FAME_TAGS = [...C.CATEGORIES.sights.tags, ...C.CATEGORIES.photo.tags];
export function fameIds(fields, rows) {
  const I = Object.fromEntries(fields.map((f, i) => [f, i])), ids = new Set();
  for (const r of rows) if (/^Q\d+$/.test(r[I.wikidata]) && (FAME_TAGS.some(([k, v]) => r[I[k]] === v) || r[I.amenity] === 'place_of_worship')) ids.add(r[I.wikidata]);
  return [...ids];
}
// Antwort von wbgetentities (props=sitelinks) → { Q-Nummer: Anzahl Wikipedia- und Schwesterprojekt-Seiten }
export function sitelinkCounts(json) {
  return Object.fromEntries(Object.entries((json && json.entities) || {}).map(([id, e]) => [id, Object.keys(e.sitelinks || {}).length]));
}

// rows + Antwort-Elemente → { fields, rows } mit den Zusatzspalten. Reine Funktion.
export function applyEnrichment(fields, rows, elements, sitelinks = {}) {
  const all = [...fields, ...EXTRA_COLUMNS.filter(f => !fields.includes(f))];
  const I = Object.fromEntries(all.map((f, i) => [f, i]));
  const out = rows.map(r => all.map((f, i) => (EXTRA_COLUMNS.includes(f) ? '' : r[i] ?? '')));
  const late = new Set(), parks = new Map(), segs = []; // segs: [lat, lon, Länge in m] je Teilstück
  for (const e of elements) {
    const t = e.tags || {}, p = midOf(e);
    if ((t.leisure === 'park' || t.leisure === 'garden') && e.bounds) {
      const { minlat, minlon, maxlat, maxlon } = e.bounds;
      const m2 = Math.round((maxlat - minlat) * mLat * (maxlon - minlon) * mLon(p.lat) * PARK_FILL);
      const k = posKey(p.lat, p.lon);
      if (m2 > (parks.get(k) || 0)) parks.set(k, m2);
    }
    if (BAR_AMENITIES.includes(t.amenity) && opensLate(t.opening_hours)) late.add(posKey(p.lat, p.lon));
    if (t.landuse === 'construction' && p.lat != null) segs.push([p.lat, p.lon, SITE_M]);
    if ((t.highway || t.railway === 'rail') && e.geometry) for (let i = 1; i < e.geometry.length; i++) {
      const a = e.geometry[i - 1], c = e.geometry[i], len = C.distM(a, c);
      // lange Geraden (Gleise) in Stücke von höchstens 50 m teilen, sonst zählt die Lage der Mitte für alles
      for (let j = 0, n = Math.max(1, Math.ceil(len / 50)); j < n; j++) segs.push([a.lat + (c.lat - a.lat) * (j + 0.5) / n, a.lon + (c.lon - a.lon) * (j + 0.5) / n, len / n]);
    }
  }
  for (const r of out) {
    if (r[I.leisure] === 'park' || r[I.leisure] === 'garden') r[I.area] = parks.get(posKey(r[0], r[1])) || '';
    const links = sitelinks[r[I.wikidata]];
    if (links) r[I.fame] = links;
    if (BAR_AMENITIES.includes(r[I.amenity]) && late.has(posKey(r[0], r[1]))) r[I.late] = 1;
    if ((r[I.place] || r[I.admin_level]) && segs.length) { // 1..101: 0 hieße „leer“, 1 = keine Straße und kein Gleis in der Nähe
      const at = { lat: +r[0], lon: +r[1] }, dLat = NOISE_M / mLat;
      let len = 0;
      for (const [lat, lon, m] of segs) if (Math.abs(lat - at.lat) <= dLat && C.distM(at, { lat, lon }) <= NOISE_M) len += m;
      r[I.noise] = 1 + Math.round(Math.min(1, len / NOISE_FULL) * 100);
    }
  }
  return elements.some(e => e.tags && e.tags.natural === 'coastline') ? markCoast(all, out) : { fields: all, rows: out };
}

// Spalten, deren Werte bleiben, wie sie sind (0 = leer); alle anderen außer lat/lon bekommen ein Wörterbuch
const PLAIN = ['name', 'wikidata', ...EXTRA_COLUMNS];
const isCoord = f => f === 'lat' || f === 'lon';

// Zeilen → spaltenweise Ablage (Gegenstück zu C.fileRows): häufige Werte bekommen die kleinen Codes
function encode(fields, rows) {
  const dict = {}, cols = {};
  fields.forEach((f, i) => {
    const col = rows.map(r => r[i] ?? '');
    if (isCoord(f)) {
      let prev = 0;
      cols[f] = col.map(x => { const v = Math.round(x * C.COORD_SCALE), step = v - prev; prev = v; return step; });
    } else if (PLAIN.includes(f)) cols[f] = col.map(x => (x === '' ? 0 : x));
    else {
      const count = new Map();
      for (const x of col) if (x !== '') count.set(x, (count.get(x) || 0) + 1);
      dict[f] = [...count.keys()].sort((a, b) => count.get(b) - count.get(a));
      const code = new Map(dict[f].map((w, n) => [w, n + 1]));
      cols[f] = col.map(x => code.get(x) || 0);
    }
  });
  return { dict, cols };
}

// Eine Spalte pro Textzeile
export function serialize(d) {
  const { rows, ...head } = d;
  const { dict, cols } = encode(d.fields, rows);
  const h = JSON.stringify({ ...head, dict });
  return h.slice(0, -1) + ',"cols":{\n' + d.fields.map(f => `${JSON.stringify(f)}:${JSON.stringify(cols[f])}`).join(',\n') + '\n}}\n';
}

// Neuer Abruf, gleicher Inhalt: alten Stand (t, source, ms) behalten, damit Datei, Git-Diff und Browser-Cache gleich bleiben.
// Nur bis STAMP_DAYS: danach neu stempeln, sonst gälten frisch geholte Daten als veraltet (check-data ab 90, App ab 120 Tagen).
export const STAMP_DAYS = 60;
export function serializeKeepingStamp(data, oldText, now = Date.now()) {
  let old = null;
  try { old = JSON.parse(oldText); } catch {}
  if (old && now - old.t < STAMP_DAYS * 864e5) {
    const same = serialize({ ...data, t: old.t, source: old.source, ms: old.ms });
    if (same === oldText) return same;
  }
  return serialize(data);
}

// Geladene Datei (Format 1 oder 2) → Objekt mit rows, wie buildCity es liefert
export function expand(file) {
  if (!file || !file.cols) return file;
  const { dict, cols, ...head } = file;
  return { ...head, rows: C.fileRows(file) };
}

// Kurzbericht alt/neu je Stadt (für die PR-Beschreibung)
export function summary(d) {
  const iP = d.fields.indexOf('place'), iN = d.fields.indexOf('name');
  const areas = new Set(d.rows.filter(r => C.PLACE_TYPES.includes(r[iP]) && r[iN]).map(r => r[iN])).size;
  return { rows: d.rows.length, areas, kb: Math.round(Buffer.byteLength(serialize(d)) / 1024) };
}

// IDEEN 839: wie viele Menschen die geholten Orte zuletzt bearbeitet haben. Dieselbe Abfrage wie die App, aber nur die Nutzer-Nummer
// (out meta). Gespeichert wird allein die Anzahl, keine Nummern und keine Namen.
export function mappersQuery(bbox) {
  const q = C.overpassQuery(bbox), head = /^\[out:csv\(.*?\)\]/, tail = /\);out center qt;$/;
  if (!head.test(q) || !tail.test(q)) throw new Error('overpassQuery: Kopf oder Ausgabe nicht gefunden, Abfrage geändert?');
  return q.replace(head, '[out:csv(::uid;false)]').replace(tail, ');out meta qt;');
}
export const countMappers = text => new Set(String(text).split('\n').map(x => x.trim()).filter(x => /^[1-9]\d*$/.test(x))).size;

// Zentrum aus Nominatim-Treffer und gespeicherter bbox: ist eine Achse auf beiden Seiten auf BBOX_HALF beschnitten,
// liegt das Zentrum der damaligen Abfrage genau in der Mitte (Nominatim kann sich seitdem verschoben haben).
export function centreFor(bbox, hit) {
  const [s, w, n, e] = bbox, h = C.BBOX_HALF;
  const midLat = (s + n) / 2, hl = h / Math.cos(midLat * Math.PI / 180);
  const lat = Math.abs(n - s - 2 * h) < 1e-6 ? midLat : hit[0];
  const lon = Math.abs(e - w - 2 * hl) < 1e-4 ? (w + e) / 2 : hit[1];
  return [lat, lon];
}

// Overpass-Abfrage mit Tabulator als Trenner (Namen mit „|“ bleiben ganz). Seit shared/core.js liefert C.overpassQuery schon den Tabulator,
// daher nur noch die Abfrage aus dem Kern (der Trenner wird dort gesetzt, nicht mehr hier ersetzt).
export function overpassQueryTab(bbox) {
  return C.overpassQuery(bbox);
}

// Gegenstück zu parseOverpassCsv (core.js) für tabulatorgetrennte Antworten. Zeilen mit falscher Spaltenzahl werden gezählt.
export function parseOverpassTsv(text) {
  const rows = []; let dropped = 0;
  for (const line of String(text).split('\n').slice(1)) {
    if (!line) continue;
    const v = line.split('\t');
    if (v.length !== C.FIELDS.length) { dropped++; continue; }
    rows.push(v.map(C.unquoteCsv));
  }
  return { rows, dropped };
}
