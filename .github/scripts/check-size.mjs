// Größengrenzen, damit die Seite schlank bleibt (Bytes, unkomprimiert). Anpassen nur mit Begründung im PR.
import { readdirSync, statSync, existsSync, appendFileSync, readFileSync } from 'node:fs';
import { brotliCompressSync } from 'node:zlib';

const LIMITS = { 'web/index.html': 90_000, 'web/en.html': 90_000, // DE/EN: beide über 97 % der alten 80 KB (unkomprimiert, ausgeliefert mit Brotli)
   'web/app.html': 49_000 /* R6-296 bis R6-304: Chips, Personenfarben, ausgeschlossene Viertel; davor: Ankerpunkt-Feld, Endbeschriftungen, Sticky-Karte; R5-158 ff.: ein Skript-Verweis mehr; R6-225 (Kontrastmodus), R6-232 (srcset), R6-187 (Hinweis, welche Wünsche nur das Plugin prüft); R6-277/278/279: Listen-Umschalter, Ergebnisliste, Fehlerzeile */, 'web/en/app.html': 49_500 /* englische Fassung ist länger als die deutsche Quelle */, 'web/404.html': 10_000, 'web/datenschutz.html': 24_000 /* IDEEN 438: Absatz zum Zwischenspeicher vor Overpass. 26.12.2026 (Merge bis #356): main selbst lag darüber (21 469 Bytes), CI war rot. */ /* 2026-12-26: Preisniveau-Absatz und bis zu 50 Städtenamen; vorher 21_700 (Satz zu „Vor Ort nachsehen“; main lag bei 21 058). 2026-12-26: Open-Meteo, Nager.Date, Photon, Grenzen; vorher 20_000 */, 'web/impressum.html': 10_000, city: 40_000, /* Stadtseiten: Steckbrief, SVG je Reisetyp und Rechenweg (R10) machen sie etwa 10 KB größer */ jsEach: 140_000 /* IDEEN 674–683: app-top.js und Teilen-Link mit Ergebnis, +0,8 KB (Branch lag bei 131 000). */ /* 26.12.2026 (Merge bis #356): main selbst lag darüber (app.js 130 348), CI war rot. */ /* 2026-12-26: mit IDEEN 626–633 liegt scoring.js über 132 KB. */ /* 2026-12-26: scoring.js mit Strandwunsch und Preisniveau 130,6 KB (main 128,4 KB); vorher 130_000. R7-491: app.js lag auf main schon bei 125,7 KB, über 118 000, CI war rot. */ /* R6-295 bis R6-304; davor: R6-213 bis R6-222: Rückgängig-Stapel, Fokus, Text-Einfügen in app.js (+3,3 KB; lag auf main schon bei 94,2 KB, über der alten Grenze 90 000) */ /* R5-158 bis R5-165: app.js 88 KB (lag auf main schon bei 86,6 KB, über der alten Grenze), scoring.js knapp 84 KB */ /* R5-13 bis R5-15: Löschknopf, Initialen im Link und Ablauf der Reise in app.js (+1,2 KB), vorher 82 000 */ /* Web Worker für die Wertung großer Städte (app.js, 1006), vorher 80 000; */ /* Ankerpunkt, Ankunfts- und Ruhe-Balken (scoring.js, app.js; app.js lag schon bei 75,7 KB); R12: scoring.js wächst durch t()-Aufrufe um 3,4 KB auf 72,7 KB */, jsTotal: 680_000 /* IDEEN 286 bis 295: app-stay.js (Unterkunft und Kosten, ca. 13 KB) samt englischen Texten. I-247 bis I-256: neue Module reise.js und reise-ui.js (ca. 38 KB) samt englischen Texten; davor lag main bei 421 KB, Grenze 436 000. */ /* 2026-12-26: main nach Merge (Suche vor Ort, Mitreisende u. a.) plus die 49 KB der IDEEN 316–325: 622,7 KB. */ /* 2026-12-26: main lag schon bei 558 KB (über 520), mit IDEEN 626–633 bei 569. */ /* 2026-12-26: Strandwunsch und Preisniveau je Viertel (512,4 KB); vorher 510_000. 2026-12-26: main lag schon bei 480,8 KB, mit app-trip.js 503,2 KB. Davor 500_000: */ /* 2026-12-26: main lag schon bei 459,3 KB (über seiner Grenze 436 000), mit app-trip.js 481,6 KB. Davor 465_000: */ /* Zusammenführung mit main (Gruppen-Abstimmung, Sterne u. a.): zusammen 452,7 KB. Davor 450_000: */ /* app-trip.js (Wetter, Feiertage, Ereignisse, Vorschläge, Grenzen, samt englischen Texten, ~22 KB); main lag bei 421 KB */ /* davor 436_000: */ /* R7-491: main lag schon bei 420,5 KB, über 396 000. */ /* R6-295 bis R6-304; main lag schon bei 378,5 KB, über 356 000; davor: R6-213 bis R6-222 (+3,3 KB); main lag schon bei 350,5 KB, über 345 000 */ /* R5-158 bis R5-165: neue Module insights.js und app-more.js (zusammen ca. 25 KB) samt englischen Texten; auf main waren es schon 300 KB */ /* R5-13 bis R5-15 (+2,5 KB), vorher 290 000 */ /* Ankerpunkt (+3 KB), Rest der Reserve für die nächsten Viertel-Finder-Ideen; R12: R12: i18n.js und die englischen Wörterbücher (i18n-en-*.js) für /en/app */ }; // R11: gruppe.js (9 KB) und vergleich.js (17 KB) sind neue, getrennte Seiten-Skripte (Gruppen-Abstimmung, Städtevergleich), die Summe stieg von 175 auf 202 KB; R10: scoring.js wächst um ca. 6 KB (Typ-Link, Sensitivität, Konfidenz, Ruhe, Steckbrief), daher jsEach 70 KB; R8: app.js/scoring.js lagen bei 59,4/57,9 KB, Viertel-Finder-Fixes brauchen 3–5 KB; R7: app-extra.js (Viertel-Features) kam dazu; unkomprimiert gemessen, ausgeliefert mit Brotli
const errors = [];
const warnings = [];
const WARN_AT = 0.9; // Frühwarnung ab 90 % der Grenze
const size = (f) => statSync(f).size;
const pages = Object.keys(LIMITS).filter((f) => f.startsWith('web/'));
const cityPages = ['staedte', 'en/cities'].flatMap((d) => readdirSync(`web/${d}`).filter((f) => f.endsWith('.html')).map((f) => `web/${d}/${f}`));
for (const f of [...pages, ...cityPages]) {
  const max = LIMITS[f] ?? LIMITS.city;
  if (size(f) > max) errors.push(`${f}: ${size(f)} > ${max} Bytes`);
  else if (size(f) > max * WARN_AT) warnings.push(`${f}: ${size(f)} Bytes, über 90 % der Grenze ${max}`);
}
// Vorschaubilder (og*) und alle Medien zusammen (Bytes)
const OG_MAX = 200_000, MEDIA_TOTAL = 5_500_000;
for (const f of readdirSync('web').filter((f) => /^og[\w-]*\.(png|jpe?g)$/.test(f)).map((f) => `web/${f}`)) if (size(f) > OG_MAX) errors.push(`${f}: ${size(f)} > ${OG_MAX} Bytes`);
const listAll = (dir) => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? listAll(`${dir}/${d.name}`) : [`${dir}/${d.name}`]) : [];
const mediaTotal = listAll('web/media').reduce((sum, f) => sum + size(f), 0);
if (mediaTotal > MEDIA_TOTAL) errors.push(`web/media zusammen: ${mediaTotal} > ${MEDIA_TOTAL} Bytes`);
else if (mediaTotal > MEDIA_TOTAL * WARN_AT) warnings.push(`web/media zusammen: ${mediaTotal} Bytes, über 90 % der Grenze ${MEDIA_TOTAL}`);
const js = readdirSync('web').filter((f) => f.endsWith('.js')).map((f) => `web/${f}`);
let total = 0;
const PAGE_JS = /^web\/(theme-[a-z]+|home-[a-z]+|page404|app-boot|app-ui|tt|score-worker|widget|wahl|planen(-core)?|quartett)\.js$/; // Seitenskripte (früher inline), nicht im App-Budget
for (const f of js) {
  if (!PAGE_JS.test(f)) total += size(f);
  if (size(f) > LIMITS.jsEach) errors.push(`${f}: ${size(f)} > ${LIMITS.jsEach} Bytes`);
  else if (size(f) > LIMITS.jsEach * WARN_AT) warnings.push(`${f}: ${size(f)} Bytes, über 90 % der Grenze ${LIMITS.jsEach}`);
}
// Städtedaten und Bilder: Grenzen je Datei (Bytes)
const walk = (dir) => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]) : [];
for (const f of walk('web/data').filter((f) => f.endsWith('.json'))) if (size(f) > 2_500_000) errors.push(`${f}: ${size(f)} > 2500000 Bytes`);
for (const f of [...walk('web'), ].filter((f) => /\.(png|jpe?g|webp)$/.test(f) && !f.includes('/data/'))) if (size(f) > 400_000) errors.push(`${f}: ${size(f)} > 400000 Bytes`);
// Fotos der Startseite: Regel aus LUMINA-PROMPTS.md („jede Datei unter 150 KB“)
for (const f of walk('web/media').filter((f) => /^web\/media\/[^/]+\.(jpe?g|webp)$/.test(f))) if (size(f) >= 150_000) errors.push(`${f}: ${size(f)} >= 150000 Bytes (LUMINA-PROMPTS.md)`);
// Städtekacheln in voller Größe (680 px, ohne die -340-Fassungen): Gesamtbudget aller zehn (R7-331)
const tiles = walk('web/media/staedte').filter((f) => f.endsWith('.webp') && !f.endsWith('-340.webp')).reduce((n, f) => n + size(f), 0);
if (tiles > 820_000) errors.push(`web/media/staedte (680 px) zusammen: ${tiles} > 820000 Bytes`);
if (total > LIMITS.jsTotal) errors.push(`web/*.js zusammen: ${total} > ${LIMITS.jsTotal} Bytes`);
// In GitHub Actions: Größen ins Job-Summary, damit Wachstum je PR sichtbar wird
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = [...js, ...pages, ...cityPages].map((f) => `| ${f} | ${size(f)} | ${f.endsWith('.js') ? LIMITS.jsEach : LIMITS[f] ?? LIMITS.city} |`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Größen (Bytes, unkomprimiert)\n\n| Datei | Größe | Grenze |\n| --- | ---: | ---: |\n${rows.join('\n')}\n| web/*.js zusammen | ${total} | ${LIMITS.jsTotal} |\n| web/media zusammen | ${mediaTotal} | ${MEDIA_TOTAL} |\n\n`);
  const data = walk('web/data').filter((f) => f.endsWith('.json'));
  const br = data.reduce((n, f) => n + brotliCompressSync(readFileSync(f)).length, 0);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Städtedaten (web/data, ${data.length} JSON-Dateien): ${br} Bytes Brotli\n\n`);
}
for (const w of warnings) console.warn('Warnung: ' + w);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`Größen ok (web/*.js zusammen ${total} Bytes)`);
