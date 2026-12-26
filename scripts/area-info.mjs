// Holt je Viertel der vorab geladenen Städte eine Kurzbeschreibung (Wikipedia-Auszug, IDEEN 104) und ein Foto
// (Wikimedia Commons über Wikidata P18, IDEEN 103) und schreibt web/data/info/<stadt>.json samt index.json.
// Aufruf: node scripts/area-info.mjs [stadt ...]   (ohne Städte: alle Dateien in web/data/)
// Die Städtedaten speichern keine Wikidata-Nummer: gesucht wird nach dem Namen, ein Treffer zählt nur,
// wenn seine Koordinate (P625) nah am Viertel liegt. Lieber kein Eintrag als der falsche.
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const C = require('../shared/core.js');
const DATA = new URL('../web/data/', import.meta.url);
const OUT = new URL('info/', DATA);
const UA = 'StayMatch-prefetch (+https://github.com/Pschmetzer/staymatch)';
export const MAX_M = 1500; // weiter weg ist es ein anderer Ort gleichen Namens
export const THUMB_W = 640;
const TEXT_MAX = 280;
// Nur freie Lizenzen, die eine Nennung im Bild-Untertitel erfüllt
const FREE = /^(cc0|cc[ -]by(-sa)?([ -]\d(\.\d)?)?([ -][a-z]{2,})?|public domain|pd\b.*)$/i;

const strip = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

// Ein bis zwei Sätze: ganze Sätze bis TEXT_MAX Zeichen, sonst am Wortende kürzen
export function shorten(text, max = TEXT_MAX) {
  const s = String(text || '').replace(/\s*\([^()]*(\([^()]*\))?[^()]*\)/, '').replace(/\s+/g, ' ').trim(); // erste Klammer: meist Lautschrift
  if (s.length <= max) return s;
  const cut = s.slice(0, max), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '));
  return end > 80 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '') + ' …';
}

// Bester Kandidat: Name (Bezeichnung oder Alias) passt, Koordinate höchstens MAX_M entfernt, der nächste gewinnt
export function pickEntity(area, entities) {
  const n = C.norm(area.name);
  let best = null;
  for (const e of entities) {
    const at = e.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
    if (!at) continue;
    const names = [...Object.values(e.labels || {}), ...Object.values(e.aliases || {}).flat()].map(x => C.norm(x.value));
    if (!names.includes(n)) continue;
    const m = C.distM(area, { lat: at.latitude, lon: at.longitude });
    if (m <= MAX_M && (!best || m < best.m)) best = { e, m };
  }
  return best && best.e;
}

// Antwort von Commons (imageinfo mit extmetadata) → Foto mit Urheber und Lizenz, oder null
export function photoOf(info) {
  if (!info?.thumburl || !/^https:\/\/upload\.wikimedia\.org\//.test(info.thumburl)) return null;
  const meta = info.extmetadata || {};
  const license = strip(meta.LicenseShortName?.value), author = strip(meta.Artist?.value).slice(0, 80);
  if (!FREE.test(license) || (!author && !/^(cc0|public domain|pd)/i.test(license))) return null;
  return { src: info.thumburl, page: info.descriptionurl, author, license, ...(meta.LicenseUrl?.value ? { licenseUrl: meta.LicenseUrl.value } : {}) };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(host, params) {
  const url = `https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', ...params });
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
    if (r.ok) { await sleep(100); return r.json(); }
    if (i >= 3 || (r.status !== 429 && r.status < 500)) throw new Error(`${host}: ${r.status}`);
    await sleep(5000 * (i + 1));
  }
}

async function areaInfo(area, get) {
  const found = await get('www.wikidata.org', { action: 'wbsearchentities', search: area.name, language: 'de', uselang: 'de', type: 'item', limit: '7' });
  const ids = (found.search || []).map(x => x.id);
  if (!ids.length) return null;
  const got = await get('www.wikidata.org', { action: 'wbgetentities', ids: ids.join('|'), props: 'claims|labels|aliases|sitelinks' });
  const e = pickEntity(area, Object.values(got.entities || {}));
  if (!e) return null;
  const out = { name: area.name, lat: area.lat, lon: area.lon, q: e.id };
  for (const lang of ['de', 'en']) {
    const title = e.sitelinks?.[`${lang}wiki`]?.title;
    if (!title) continue;
    const res = await get(`${lang}.wikipedia.org`, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '2', titles: title });
    const text = shorten(Object.values(res.query?.pages || {})[0]?.extract);
    if (text) out[lang] = { text, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` };
  }
  const file = e.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  if (file) {
    const res = await get('commons.wikimedia.org', { action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: String(THUMB_W), titles: 'File:' + file });
    const img = photoOf(Object.values(res.query?.pages || {})[0]?.imageinfo?.[0]);
    if (img) out.img = img;
  }
  return out.de || out.en || out.img ? out : null;
}

export async function cityInfo(areas, get = api, log = () => {}) {
  const out = [];
  let failed = 0;
  for (const a of areas) {
    try { const x = await areaInfo(a, get); if (x) out.push(x); }
    catch (e) { failed++; log(`  ${a.name}: ${e.message}`); if (failed > 10) throw new Error('zu viele Fehler, Abbruch'); }
  }
  return out;
}

async function main(names) {
  require('../web/scoring.js');
  const SM = globalThis.StayMatch;
  const files = (await readdir(DATA)).filter(f => f.endsWith('.json') && f !== 'index.json' && (!names.length || names.includes(f.slice(0, -5))));
  await mkdir(OUT, { recursive: true });
  const index = JSON.parse(await readFile(new URL('index.json', OUT), 'utf8').catch(() => '{}'));
  for (const f of files.sort()) {
    console.log('→', f);
    const d = JSON.parse(await readFile(new URL(f, DATA), 'utf8'));
    const { areas } = SM.buildData(SM.fromFile(d).rows); // dieselben Viertel wie in der App
    const list = await cityInfo(areas.map(a => ({ name: a.name, lat: a.lat, lon: a.lon })), api, console.warn);
    if (!list.length) { console.warn('  nichts gefunden, Datei bleibt unverändert'); continue; }
    await writeFile(new URL(f, OUT), JSON.stringify({ license: 'Texte: Wikipedia, CC BY-SA 4.0. Fotos: Wikimedia Commons, Lizenz je Eintrag.', areas: list }) + '\n');
    index[f] = list.length;
    await writeFile(new URL('index.json', OUT), JSON.stringify(index, null, 1) + '\n');
    console.log(`  ${list.length} von ${areas.length} Vierteln, ${list.filter(x => x.img).length} mit Foto`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main(process.argv.slice(2));
