// Lädt die OpenStreetMap-Daten beliebter Städte vorab und schreibt sie nach web/data/.
// Die Web-App nutzt diese Dateien zuerst und fragt Overpass nur für andere Städte.
// Aufruf: node scripts/prefetch-cities.mjs [Optionen] [Stadt ...]   (ohne Städte: Liste aus scripts/cities.json)
//   --dry-run    holen, prüfen, Bericht ausgeben, nichts schreiben
//   --force      auch schreiben, wenn die neue Datei deutlich weniger Zeilen hat als die alte
//   --geocode    vorhandene Städte neu bei Nominatim suchen (sonst bleiben Suchfläche und Zentrum der alten Datei)
//   --resume     nach Abbruch weitermachen: Städte überspringen, die der letzte (abgebrochene) Lauf schon geschrieben hat
//   --no-reduce  neue Stadt ohne Datenreduktion (sonst fehlen unbenannte Gärten, siehe Feld reduced und city-data.mjs)
//   --reprocess  nichts holen: vorhandene Dateien neu aufbereiten (Format, Filter) und Index/NOTICE neu schreiben
// Rücksicht auf die freiwilligen Server: eine Stadt nach der anderen, Pause dazwischen.
// Danach müssen die Stadtseiten neu erzeugt werden (scripts/build-city-pages.mjs); beides in einem: npm run cities
// Ablauf einer Datenauffrischung: CONTRIBUTING.md, Abschnitt „Städtedaten aktualisieren“.
import { writeFile, readFile, rename, mkdir, readdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as zc } from 'node:zlib';
import { buildCity, serializeKeepingStamp, summary, queryHash, mergeDuplicates, overpassQueryTab, parseOverpassTsv, MIN_ROWS, MIN_SHARE, NAME_WARN, LICENSE, ATTRIBUTION, expand, enrichQuery, applyEnrichment, fameIds, sitelinkCounts, EXTRA_COLUMNS, mappersQuery, countMappers, boundaryQuery, boundarySegments, insideBoundary } from './city-data.mjs';
import { applySlopes, loadElevation } from './slope.mjs';

// gemeinsamer Kern (gleiche Abfrage, gleiche Felder, gleiche Ortsauswahl wie die Web-App)
const require = createRequire(import.meta.url);
const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const OUT = new URL('../web/data/', import.meta.url);
const LIST = new URL('cities.json', import.meta.url);
const NOTICE = new URL('NOTICE.md', OUT);
const EXTRAS = new URL('areas-extra.json', import.meta.url);
const BOUNDARIES = new URL('boundaries.json', import.meta.url); // Städte, die nach der Verwaltungsgrenze gefiltert werden (R5-153)
const TARGETS = new URL('target-cities.json', import.meta.url); // Schreibweisen der noch zu ladenden Städte
const BR_TOTAL = 7_000_000; // wie scripts/check-data.mjs
const FIELDS = C.FIELDS, SERVERS = C.OVERPASS_SERVERS;
const UA = 'StayMatch-prefetch (+https://github.com/Pschmetzer/staymatch)';

const norm = C.normCity; // muss zur Suche in der Web-App passen
export const slug = c => norm(c).replace(/\s+/g, '-');
// Index (Suchbegriff → Datei): alle Aliase und der Name aus den Daten zeigen auf die Datei der Stadt
export function mergeIndex(index, key, aliases, cityName) {
  for (const a of [...aliases, norm(cityName)]) index[a] = `${key}.json`;
  return index;
}
// Warum eine neue Datei nicht geschrieben wird (null = in Ordnung): zu wenig Zeilen oder deutlich weniger als bisher
export function rowsProblem(rows, oldRows, { force = false, reprocess = false } = {}) {
  if (rows < MIN_ROWS) return `nur ${rows} Zeilen (Minimum ${MIN_ROWS}), Datei bleibt unverändert`;
  if (!reprocess && oldRows && rows < oldRows * MIN_SHARE && !force) return `nur ${rows} statt bisher ${oldRows} Zeilen (unter ${MIN_SHARE * 100} %), Teilantwort? Mit --force trotzdem schreiben`;
  return null;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = async (u, d) => JSON.parse(await readFile(u, 'utf8').catch(() => JSON.stringify(d)));
// Erst in eine Nachbardatei schreiben, dann umbenennen: ein Abbruch hinterlässt nie halbes JSON
async function writeAtomic(u, text) { const tmp = new URL(u.href + '.tmp'); await writeFile(tmp, text); await rename(tmp, u); }

// Wie die App: bis zu 5 Treffer, nur Reiseziele (keine Straße, kein Land), StayMatch.placeChoices wählt; Vorabladen nimmt den ersten und warnt bei mehreren
// Netzfehler, Zeitüberschreitung, kaputtes JSON, 429 und 5xx werden wiederholt (Pause wächst: 10, 20, 30, 40 s).
// „Nicht gefunden“ und andere 4xx ändern sich nicht durch Warten: sofort abbrechen.
const GEOCODE_TRIES = 5;
async function geocode(city) {
  let last;
  for (let i = 1; i <= GEOCODE_TRIES; i++) {
    let found;
    try {
      const r = await fetch(C.nominatimUrl(city, 'de', 5) + '&addressdetails=1', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (r.ok) found = await r.json();
      else if (r.status === 408 || r.status === 429 || r.status >= 500) last = `Status ${r.status}`;
      else throw Object.assign(new Error(`Nominatim antwortet ${r.status}`), { final: true });
    } catch (e) {
      if (e.final) throw e;
      last = e.message;
    }
    if (found !== undefined) {
      const choices = SM.placeChoices(found, 4, SM.isDestination);
      if (!choices.length) throw new Error('nicht gefunden: ' + city);
      if (choices.length > 1) console.warn(`  Hinweis: ${choices.length} Orte für „${city}“, nehme ${choices[0].display_name}`);
      return { ...C.geoFromNominatim(choices[0]), country: (choices[0].address?.country_code || '').toUpperCase() };
    }
    if (i < GEOCODE_TRIES) {
      console.warn(`  Nominatim: ${last}, neuer Versuch in ${i * 10} s`);
      await sleep(i * 10000);
    }
  }
  throw new Error(`Nominatim nicht erreichbar (${GEOCODE_TRIES} Versuche, zuletzt: ${last})`);
}

async function overpass(bbox) {
  let last;
  for (let round = 0; round < 2; round++) for (const url of SERVERS) {
    try {
      const t0 = Date.now();
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(C.overpassQuery(bbox)), headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(120000) });
      const t = await r.text();
      if (r.ok && t.startsWith('@lat')) return { text: t, source: new URL(url).host, ms: Date.now() - t0 };
      last = new Error(`${url}: ${r.status}`);
    } catch (e) { last = e; }
    await sleep(15000);
  }
  throw last;
}

// Bekanntheit: Zahl der Sitelinks je Wikidata-Objekt, 50 je Anfrage (Grenze der API)
async function sitelinks(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&props=sitelinks&format=json&ids=${ids.slice(i, i + 50).join('|')}`;
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`wikidata.org: ${r.status}`);
    Object.assign(out, sitelinkCounts(await r.json()));
    await sleep(500);
  }
  return out;
}

// Verwaltungsgrenze einer Stadt aus boundaries.json
async function boundary(qid) {
  let last;
  await sleep(5000);
  for (const url of SERVERS) {
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(boundaryQuery(qid)), headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      const j = await r.json();
      if (j.remark) throw new Error(`${url}: ${j.remark}`);
      return boundarySegments(j.elements);
    } catch (e) { last = e; await sleep(3000); }
  }
  throw last;
}

// Zusatzdaten (Parkflächen, Lärm, Öffnungszeiten, Bekanntheit): eine zweite Overpass-Abfrage und Wikidata.
async function enrich(bbox, fields, rows) {
  let last;
  await sleep(5000);
  for (const url of SERVERS) {
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(enrichQuery(bbox)), headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      const j = await r.json();
      if (j.remark || !j.elements) throw new Error(`${url}: ${j.remark || 'keine Elemente'}`);
      return applyEnrichment(fields, rows, j.elements, await sitelinks(fameIds(fields, rows)));
    } catch (e) { last = e; await sleep(3000); }
  }
  throw last;
}

// IDEEN 839: Zahl der Mitwirkenden. Nur ein Dank in der App, deshalb kein Grund, den Lauf abzubrechen.
async function mappers(bbox) {
  await sleep(5000);
  for (const url of SERVERS) {
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(mappersQuery(bbox)), headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(120000) });
      const n = r.ok ? countMappers(await r.text()) : 0;
      if (n) return n;
    } catch {}
    await sleep(3000);
  }
  console.warn('  Zahl der Mitwirkenden nicht geholt');
  return 0;
}

const brLen = text => brotliCompressSync(Buffer.from(text), { params: { [zc.BROTLI_PARAM_QUALITY]: 5 } }).length;
const pct = (a, b) => (b ? `${a >= b ? '+' : ''}${Math.round((a / b - 1) * 100)} %` : 'neu');
const report = [];
function addReport(key, old, d, extra = '') {
  const o = old ? summary(old) : null, s = summary(d);
  report.push(`| ${key} | ${o ? o.rows : '–'} → ${s.rows} (${pct(s.rows, o && o.rows)}) | ${o ? o.areas : '–'} → ${s.areas} | ${o ? o.kb : '–'} → ${s.kb} | ${extra} |`);
}
function logStats(stats) {
  const parts = [`${stats.out} Zeilen`];
  if (stats.empty) parts.push(`${stats.empty} ohne Viertel/Kategorie oder mit falscher Spaltenzahl verworfen`);
  if (stats.outside) parts.push(`${stats.outside} außerhalb der bbox verworfen`);
  if (stats.clipped) parts.push(`${stats.clipped} jenseits der Verwaltungsgrenze verworfen`);
  if (stats.placeCleared) parts.push(`${stats.placeCleared}× place ohne Viertel-Typ geleert`);
  console.log('  ' + parts.join(', '));
  const x = stats.extra;
  if (x && (x.dropped || x.far || x.added)) console.log(`  areas-extra: ${x.added} ergänzt, ${x.dropped} entfernt, ${x.far} als Vorort entfernt`);
  for (const n of stats.longNames.slice(0, 5)) console.warn(`  Warnung: Name über ${NAME_WARN} Zeichen: ${n}`);
}

// NOTICE.md: Tabelle der Abrufdaten zwischen den Markierungen neu schreiben
async function writeNotice(files) {
  const rows = [];
  for (const f of files.sort()) {
    let d = null;
    try { d = expand(await readJson(new URL(f, OUT), null)); } catch (e) { console.warn(f, 'unlesbar:', e.message); }
    if (d && d.rows) rows.push(`| ${d.city} | \`${f}\` | ${new Date(d.t).toISOString().slice(0, 10)} | ${d.rows.length} |`);
  }
  const table = ['| Stadt | Datei | Abruf | Zeilen |', '| --- | --- | --- | --- |', ...rows].join('\n');
  const text = await readFile(NOTICE, 'utf8');
  const next = text.replace(/(<!-- staedte:start -->)[\s\S]*?(<!-- staedte:end -->)/, `$1\n${table}\n$2`);
  if (next !== text) await writeAtomic(NOTICE, next);
}

async function main(args) {
  const flag = f => args.includes(f);
  const DRY = flag('--dry-run'), FORCE = flag('--force'), REPROCESS = flag('--reprocess'), RESUME = flag('--resume'), GEOCODE = flag('--geocode');
  const NO_REDUCE = flag('--no-reduce');
  const names = args.filter(a => !a.startsWith('--'));
  const list = await readJson(LIST, {});
  const extras = await readJson(EXTRAS, {});
  const boundaries = await readJson(BOUNDARIES, {});
  const targets = await readJson(TARGETS, {});
  // Brotli-Summe der vorhandenen Dateien (ohne die Stadt, die gerade neu geschrieben wird): zeigt vor dem Schreiben, ob das Budget reicht
  async function brotliOthers(skip) {
    let sum = 0;
    for (const f of (await readdir(OUT)).filter(f => f.endsWith('.json') && f !== 'index.json' && f !== skip)) sum += brLen(await readFile(new URL(f, OUT)));
    return sum;
  }
  const index = await readJson(new URL('index.json', OUT), {});
  await mkdir(OUT, { recursive: true });
  const wanted = names.length ? Object.fromEntries(names.map(c => [slug(c), list[slug(c)]?.aliases || targets[slug(c)] || [norm(c)]]))
    : Object.fromEntries(Object.entries(list).map(([k, c]) => [k, c.aliases]));
  let failed = 0, listChanged = false;
  // Wiederaufnahme-Marker: erledigte Städte des laufenden Datenlaufs (liegt im Temp-Ordner, nie im Repo)
  const STATE = new URL('file://' + path.join(tmpdir(), 'staymatch-prefetch-state.json'));
  const state = RESUME ? await readJson(STATE, { done: [] }) : { done: [] };
  const todo = Object.keys(wanted).filter(k => !state.done.includes(k));
  if (RESUME && state.done.length) console.log(`--resume: übersprungen (schon geholt): ${state.done.filter(k => k in wanted).join(', ') || '–'}`);

  for (const key of todo) {
    const aliases = wanted[key];
    const file = new URL(`${key}.json`, OUT);
    let old = null; // bleibt null, wenn die alte Datei unlesbar ist (dann kein Rückfall, andere Städte laufen weiter)
    // Pause vor jeder weiteren Stadt: so gilt sie auch für --dry-run und bei Fehlern
    if (!REPROCESS && key !== todo[0]) await sleep(30000);
    try {
      console.log('→', key);
      old = expand(await readJson(file, null));
      let built, geo, unclipped = 0;
      if (REPROCESS) {
        if (!old) throw new Error('keine Datei zum Neuaufbereiten');
        built = buildCity({ ...old, key, extras: extras[key], queryHash: old.queryHash }, old.fields, old.rows);
      } else {
        // Vorhandene Stadt: gespeicherte Suchfläche und Zentrum behalten (Nominatim verschiebt Treffer mitunter,
        // z. B. Budapest), neu suchen nur mit --geocode
        geo = old && old.center && old.bbox && !GEOCODE
          ? { name: old.city, lat: old.center[0], lon: old.center[1], bbox: old.bbox }
          : await geocode(key).then(async g => { await sleep(1500); return g; });
        const res = await overpass(geo.bbox);
        const parsed = parseOverpassTsv(res.text), dropped = parsed.dropped;
        const rows = mergeDuplicates(FIELDS, parsed.rows).rows; // Ortsdubletten (gleicher Name, nahe beieinander) je Abruf einmal
        if (dropped) console.warn(`  ${dropped} Zeilen mit falscher Spaltenzahl (z. B. Tabulator im Namen) verworfen`);
        // Neue Städte reduziert aufbauen (Budget); vorhandene behalten ihr Format, damit sich ihre Wertung nicht ändert
        const reduced = old ? old.reduced : (NO_REDUCE ? null : ['unnamedGarden']);
        // Eine schon gefilterte Datei bleibt, wie sie ist, wenn die Grenze nicht kommt; sonst geht es ungefiltert weiter
        let qid = boundaries[key], clip = null;
        // Fehlt der Eintrag (oder boundaries.json), ersetzt kein ungefilterter Abruf eine gefilterte Datei
        if (!qid && old?.boundary && !FORCE) throw new Error('Datei ist nach Verwaltungsgrenze gefiltert, aber boundaries.json nennt keine (--force hebt das auf)');
        if (qid) clip = await boundary(qid).then(segs => {
          if (!insideBoundary(segs, geo.lat, geo.lon)) throw new Error('Zentrum liegt außerhalb der Grenze');
          return segs;
        }).catch(e => {
          if (old?.boundary) throw e;
          console.warn('  Verwaltungsgrenze nicht geholt:', e.message);
          qid = null;
          return null;
        });
        // Ohne Zusatzdaten: eine Datei, die schon welche hat, bleibt unverändert; sonst geht es ohne sie weiter
        const full = await enrich(geo.bbox, FIELDS, rows).catch(e => {
          if (old && EXTRA_COLUMNS.some(f => f !== 'coast' && f !== 'slope' && old.fields.includes(f))) throw e;
          console.warn('  Zusatzdaten nicht geholt:', e.message);
          return { fields: FIELDS, rows };
        });
        const meta = { t: Date.now(), city: geo.name, center: [geo.lat, geo.lon], bbox: geo.bbox, source: res.source, ms: res.ms, queryHash: queryHash(), key, extras: extras[key], reduced, dropped };
        built = buildCity({ ...meta, boundary: qid, clip }, full.fields, full.rows);
        // Beim ersten Filtern fehlen Zeilen mit Absicht: die Teilantwort-Prüfung vergleicht dann den ungefilterten Stand
        if (clip && !old?.boundary) unclipped = buildCity(meta, full.fields, full.rows).data.rows.length;
      }
      let { data } = built;
      const { stats } = built;
      // Hangneigung (I-649) nach den Ergänzungen, damit auch nachgetragene Viertel einen Wert bekommen
      if (!REPROCESS) {
        try { data = { ...data, ...applySlopes(data.fields, data.rows, await loadElevation(data.bbox)) }; }
        catch (e) {
          if (old?.fields.includes('slope')) throw e;
          console.warn('  Höhendaten nicht geholt:', e.message);
        }
      }
      // Frisch geholt; sonst (--reprocess oder Fehler) die bisherige Zahl behalten
      const people = (!REPROCESS && await mappers(data.bbox)) || (old && old.mappers) || 0;
      if (people) data.mappers = people;
      logStats(stats);
      if (data.rows.length < MIN_ROWS) throw new Error(`nur ${data.rows.length} Zeilen (Minimum ${MIN_ROWS}), Datei bleibt unverändert`);
      // Die Teilantwort-Prüfung zählt die ungefilterten Zeilen, wenn die Datei gerade erst nach der Grenze gefiltert wird
      const problem = rowsProblem(unclipped || data.rows.length, old?.rows?.length, { force: FORCE, reprocess: REPROCESS });
      if (problem) throw new Error(problem);
      const text = serializeKeepingStamp(data, await readFile(file, 'utf8').catch(() => '')), br = brLen(text), total = (await brotliOthers(`${key}.json`)) + br;
      console.log(`  Brotli ${Math.round(br / 1024)} KB, Summe mit allen Dateien ${Math.round(total / 1024)} von ${Math.round(BR_TOTAL / 1024)} KB`);
      if (total > BR_TOTAL) throw new Error('Brotli-Budget überschritten, Datei wird nicht geschrieben');
      addReport(key, old, data, `${data.source ? `${data.source}, ${Math.round(data.ms / 1000)} s, ` : ''}${Math.round(br / 1024)} KB Brotli`);
      if (DRY) continue;
      await writeAtomic(file, text);
      mergeIndex(index, key, aliases, data.city);
      await writeAtomic(new URL('index.json', OUT), JSON.stringify(index, null, 1) + '\n');
      // Per Argument geholte Städte in die Standardliste aufnehmen, sonst frischt sie der nächste Lauf nie auf
      if (!list[key]) {
        list[key] = { name: { de: data.city, en: data.city }, country: geo?.country || '', aliases };
        listChanged = true;
        console.warn(`  Neu in scripts/cities.json: englischen Namen und Ländercode von „${key}“ prüfen`);
      }
      state.done.push(key);
      if (!REPROCESS) await writeAtomic(STATE, JSON.stringify(state));
    } catch (e) { failed++; console.error('  Fehler', key, e.message); }
  }

  if (!DRY) {
    if (listChanged) { await writeAtomic(LIST, JSON.stringify(list, null, 1) + '\n'); console.log('scripts/cities.json ergänzt'); }
    await writeNotice((await readdir(OUT)).filter(f => f.endsWith('.json') && f !== 'index.json'));
    // Stadtseiten, Übersichten, Sitemap, Datalist, Kacheln, 404-Liste und Datenschutztext gleich mit erzeugen (R6-471).
    // Erst hier laden: der Generator liest cities.json beim Import, also nach dem Schreiben oben
    if (failed < todo.length) {
      try {
        const { build } = await import('./build-city-pages.mjs');
        console.log(`${build().files} Stadtseiten, Sitemap und Städtelisten erzeugt`);
      } catch (e) { failed++; console.error('  Fehler Stadtseiten:', e.message); }
    }
  }
  console.log(`\nÄnderungsbericht (${LICENSE}, ${ATTRIBUTION}):\n| Stadt | Zeilen | Viertel | KB | Quelle |\n| --- | --- | --- | --- | --- |\n${report.join('\n')}`);
  if (!DRY && !REPROCESS) console.log('\nDanach: npm test && npm run check:data');
  if (!failed && !DRY && !REPROCESS) await rm(STATE, { force: true }); // Lauf vollständig: Marker löschen
  if (failed) { console.error(`${failed} Stadt/Städte fehlgeschlagen`); process.exitCode = 1; }
}

// nur beim direkten Aufruf, nicht beim Import (Tests)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
