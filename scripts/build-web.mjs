// Baut die auslieferbare Seite: kopiert web/ nach dist/, minifiziert JS und CSS (esbuild aus tests/node_modules),
// hängt Inhalts-Hashes (?v=) an alle JS/CSS-Verweise und Städtedaten und füllt sw.js (Build-Version, Offline-Liste).
// Quellen in web/ bleiben unverändert und lesbar. Aufruf: node scripts/build-web.mjs [--check]
// Danach liefert scripts/deploy.sh dist/ aus. OUT=<Ordner> ändert das Ziel.
import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { join, dirname, basename, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'web');
const OUT = process.env.OUT ? resolve(process.env.OUT) : join(root, 'dist');
const require = createRequire(join(root, 'tests', 'noop.js'));
let esbuild;
try { esbuild = require('esbuild'); } catch { console.error('esbuild fehlt: npm ci --prefix tests --ignore-scripts'); process.exit(1); }

const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);

rmSync(OUT, { recursive: true, force: true });
cpSync(SRC, OUT, { recursive: true, filter: (p) => basename(p) !== '.DS_Store' });

// 1) Minify. Klassische Skripte teilen sich den globalen Bereich: kein format/bundle, Top-Level-Namen bleiben erhalten.
const versions = {}; // 'app.js' → Hash
const sizes = [];
for (const f of readdirSync(OUT).filter((n) => /\.(js|css)$/.test(n) && n !== 'sw.js')) {
  const p = join(OUT, f);
  const code = readFileSync(p, 'utf8');
  const res = esbuild.transformSync(code, { loader: f.endsWith('.css') ? 'css' : 'js', minify: true, legalComments: 'none' });
  writeFileSync(p, res.code);
  versions[f] = hash(res.code);
  sizes.push([f, Buffer.byteLength(code), Buffer.byteLength(res.code)]);
}

// 2) Städtedaten: index.json verweist auf Dateien mit ?v=Hash (app.js hängt den Wert unverändert an 'data/' an)
const idxPath = join(OUT, 'data', 'index.json');
const dataFiles = [];
if (existsSync(idxPath)) {
  const idx = JSON.parse(readFileSync(idxPath, 'utf8'));
  for (const [k, file] of Object.entries(idx)) {
    if (typeof file !== 'string' || !existsSync(join(OUT, 'data', file))) continue;
    const v = hash(readFileSync(join(OUT, 'data', file)));
    idx[k] = `${file}?v=${v}`;
    if (!dataFiles.includes(idx[k])) dataFiles.push(idx[k]);
  }
  writeFileSync(idxPath, JSON.stringify(idx));
}

// 3) HTML: Verweise auf web/*.js und *.css bekommen ?v=Hash (vorhandenes ?v= wird ersetzt, nie doppelt)
let rewritten = 0;
for (const f of walk(OUT).filter((p) => p.endsWith('.html'))) {
  const html = readFileSync(f, 'utf8').replace(/\b(src|href)="((?:\.\.\/|\/)?)([\w.-]+\.(?:js|css))(?:\?v=[^"]*)?"/g, (m, attr, pre, name) => {
    if (!versions[name]) return m;
    rewritten++;
    return `${attr}="${pre}${name}?v=${versions[name]}"`;
  });
  writeFileSync(f, html);
}

// R7-395: Datum des letzten Commits neben „Code auf GitHub“ (nur im Build, ohne Fremdanfrage). Ohne git bleibt die Stelle leer.
const git = spawnSync('git', ['log', '-1', '--format=%cs'], { cwd: root, encoding: 'utf8' });
const day = /^(\d{4})-(\d\d)-(\d\d)$/.exec((git.stdout || '').trim());
if (day) {
  const [iso, y, m, d] = day;
  // IDEEN 700: Plugin-Version und Tag des letzten Updates im Footer
  const { version } = JSON.parse(readFileSync(join(root, 'extension', 'manifest.json'), 'utf8'));
  const en = new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  for (const [f, label, text] of [['index.html', 'Letzter Commit', `${d}.${m}.${y}`], ['en.html', 'Last commit', en]]) {
    const p = join(OUT, f);
    const stand = f === 'en.html' ? 'last update' : 'letztes Update';
    if (existsSync(p)) writeFileSync(p, readFileSync(p, 'utf8').replace('<!--letzter-commit-->', `<span class="meta">${label}: <time datetime="${iso}">${text}</time></span>`)
      .replace('<!--stand-->', ` · Version ${version}, ${stand} <time datetime="${iso}">${text}</time>`));
  }
}

// IDEEN 701: GitHub-Sterne, einmal beim Build geholt und fest eingesetzt (Besucher fragen nichts an).
// GITHUB_STARS=<Zahl> gibt den Wert vor, 0 lässt ihn weg (ohne Abruf). Ohne Netz oder bei Fehler bleibt die Stelle leer.
let stars = Number(process.env.GITHUB_STARS);
if (process.env.GITHUB_STARS === undefined) {
  const r = spawnSync(process.execPath, ['-e', "fetch('https://api.github.com/repos/Pschmetzer/staymatch', { headers: { 'User-Agent': 'staymatch-build' }, signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.json() : {}).then(j => console.log(j.stargazers_count || 0), () => {})"], { encoding: 'utf8', timeout: 8000 });
  stars = Number((r.stdout || '').trim());
}
if (Number.isInteger(stars) && stars > 0) {
  for (const [f, one, many, loc] of [['index.html', 'Stern', 'Sterne', 'de-DE'], ['en.html', 'star', 'stars', 'en-GB']]) {
    const p = join(OUT, f);
    if (existsSync(p)) writeFileSync(p, readFileSync(p, 'utf8').replace('<!--github-sterne-->', `<span class="meta"><span aria-hidden="true">★ </span>${stars.toLocaleString(loc)} ${stars === 1 ? one : many} ${f === 'en.html' ? 'on' : 'auf'} GitHub</span>`));
  }
}

// Größe des Plugin-ZIPs am Download-Knopf (nur im Build; ohne ZIP steht dort nur die Version)
const zipFile = join(SRC, 'staymatch-plugin.zip');
for (const f of ['index.html', 'en.html']) {
  const p = join(OUT, f);
  if (existsSync(p) && existsSync(zipFile)) writeFileSync(p, readFileSync(p, 'utf8').replaceAll('<!--zip-groesse-->', `, ${Math.ceil(statSync(zipFile).size / 1024)} KB`));
}

// 4) Service Worker: Offline-Liste aus app.html (alles Lokale, was die App-Shell lädt) + Build-Version
const sw = join(OUT, 'sw.js');
if (existsSync(sw)) {
  const appHtml = readFileSync(join(OUT, 'app.html'), 'utf8');
  const shell = new Set(['/app', '/en/app', '/manifest.webmanifest', '/data/index.json']);
  const enHtml = existsSync(join(OUT, 'en', 'app.html')) ? readFileSync(join(OUT, 'en', 'app.html'), 'utf8') : ''; // englische App: eigene Skripte (Wörterbücher), eigene Shell
  for (const m of (appHtml + enHtml).matchAll(/\b(?:src|href)="(?!https?:|data:|#|\/\/)([^"?]+\.(?:js|css|woff2|svg|png|webmanifest)(?:\?v=[0-9a-f]+)?)"/g)) shell.add('/' + m[1].replace(/^\//, ''));
  // Leaflet lädt app.html erst per Skript nach; gehört trotzdem in die Offline-Liste
  for (const l of ['/vendor/leaflet/leaflet.js', '/vendor/leaflet/leaflet.css']) shell.add(l);
  const list = [...shell].sort();
  const build = hash(list.join('\n') + list.filter((u) => u.includes('?v=')).join() + hash(readFileSync(join(OUT, 'app.html'))) + hash(enHtml));
  const src = readFileSync(sw, 'utf8')
    .replace("/*BUILD*/'dev'", JSON.stringify(build))
    .replace('/*SHELL*/[]', JSON.stringify(list));
  if (src.includes('/*BUILD*/') || src.includes('/*SHELL*/')) throw new Error('sw.js: Platzhalter nicht ersetzt');
  writeFileSync(sw, esbuild.transformSync(src, { loader: 'js', minify: true, legalComments: 'none' }).code);
  versions['sw.js'] = build;
}

// Vercel-Projektverknüpfung (nur lokal vorhanden, nicht im Repo) für `vercel deploy dist/`
if (existsSync(join(SRC, '.vercel'))) cpSync(join(SRC, '.vercel'), join(OUT, '.vercel'), { recursive: true });

if (process.argv.includes('--check')) {
  for (const p of walk(SRC)) if (!existsSync(join(OUT, relative(SRC, p)))) { console.error(`Fehlt in dist/: ${relative(SRC, p)}`); process.exit(1); }
}
const MAX_JS = 312_000; // IDEEN 286 bis 295: app-stay.js (minifiziert ca. 9 KB) ist mit enthalten; main allein 294,4 KB (über 271 000), mit den Gruppen-Funktionen 311,2 KB. Davor 271_000: 2026-12-26: „Vor Ort nachsehen“ (IDEEN 766–784, insights.js/app-more.js samt englischen Texten) +6 KB minifiziert. Davor 265_000, 2026-12-26: main lag schon bei 235,6 KB (über 223 000), mit app-trip.js 248,4 KB. Davor 235_000: app-trip.js (Reisezeit, Vorschläge, Grenzen, +8 KB minifiziert samt englischen Texten); main lag bei rund 220 KB. Davor 223_000: R7-491: main lag schon bei 215,1 KB, über 202 000, CI war rot. Davor: R6-295 bis R6-304 (+5,4 KB); main lag schon bei 193,5 KB, über 183 000. Davor: R6-213 bis R6-222 (+1,8 KB minifiziert); main lag schon bei 179,5 KB, über 178 000. R5-158 bis R5-165 (insights.js, app-more.js, +20 KB minifiziert); auf main waren es schon 152 KB, über den alten 136,5 KB. Davor: Typ-Kurzbeschreibungen und Gewichte-Fenster im Viertel-Finder (ca. 1 KB minifiziert), vorher 135 000. R12: i18n.js und die t()-Aufrufe (zweisprachige App-Skripte, +4 KB minifiziert), vorher 125 000. R11: gruppe.js (Gruppen-Abstimmung in der App, ca. 5 KB minifiziert) kam dazu, vorher 115 000; vergleich.js ist Seitenskript (siehe PAGE_JS). Budget für web/*.js nach Minify (Bytes; ausgeliefert zusätzlich mit Brotli)
const PAGE_JS = /^(theme-[a-z]+|home-[a-z]+|page404|app-boot|app-ui|tt|score-worker|stadt-share|vergleich|reisekosten|widget|wahl|shortlist|planen(-core)?|quartett|geheim|i18n-en-[a-z]+)\.js$/; // Seitenskripte (früher inline), zählen nicht zum App-Budget
const jsTotal = sizes.filter(([f]) => f.endsWith('.js') && !PAGE_JS.test(f)).reduce((n, [, , b]) => n + b, 0);
if (process.argv.includes('--check') && jsTotal > MAX_JS) { console.error(`Minifizierte JS zusammen ${jsTotal} > ${MAX_JS} Bytes`); process.exit(1); }
const kb = (n) => (n / 1024).toFixed(1);
for (const [f, a, b] of sizes) console.log(`${f.padEnd(14)} ${kb(a).padStart(6)} KB → ${kb(b).padStart(6)} KB`);
console.log(`dist/ fertig: ${Object.keys(versions).length} Dateien mit Hash, ${rewritten} Verweise, ${dataFiles.length} Datendateien`);
