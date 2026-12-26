// Kopiert den gemeinsamen Code aus shared/ nach web/ und extension/ (mit Kopfzeile; ins Plugin ohne @web-only-Blöcke).
// Aufruf: node scripts/sync-core.mjs          → Kopien schreiben
//         node scripts/sync-core.mjs --check  → Fehler, wenn eine Kopie fehlt oder abweicht (CI)
import { readdir, readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
// Datei → Ziele. i18n.js nur ins Plugin: die Website lädt es (noch) nicht, sonst würde totes Gepäck ausgeliefert.
const FILES = { 'core.js': ['web', 'extension'], 'i18n.js': ['extension'] };
const check = process.argv.includes('--check');

// Der Hinweis steht in der ersten Kommentarzeile, damit Zeilennummern (Stacktraces, Abdeckung) zu shared/ passen
const withHeader = (f, src) => {
  const head = `// GENERIERT aus shared/${f} – nicht bearbeiten! Änderungen in shared/${f}, dann: node scripts/sync-core.mjs`;
  return src.startsWith('// ') ? `${head} | ${src.slice(3)}` : `${head}\n${src}`;
};

// R6-153: Das Plugin macht keine Netzabfragen; Server-URLs, Abfragen und Viertel-Daten der Website bleiben draußen
const WEB_ONLY = /^[ \t]*\/\/ @web-only-start\n[\s\S]*?^[ \t]*\/\/ @web-only-end\n/gm;
const forTarget = (src, t) => (t === 'extension' ? src.replace(WEB_ONLY, '') : src);

let bad = 0;
const put = async (path, want, from) => {
  const dest = new URL(path, ROOT);
  if (await readFile(dest, 'utf8').catch(() => null) === want) return;
  if (check) { console.error(`✗ ${path} weicht von ${from} ab – node scripts/sync-core.mjs ausführen`); bad++; }
  else { await writeFile(dest, want); console.log(`→ ${path}`); }
};
for (const [f, targets] of Object.entries(FILES)) {
  const src = await readFile(new URL(`shared/${f}`, ROOT), 'utf8');
  for (const t of targets) {
    await put(`${t}/${f}`, withHeader(f, forTarget(src, t)), `shared/${f}`);
  }
}
// R7-581: Ferientabellen je Jahr (web/data/ferien/) ins Plugin, das zur Laufzeit nichts laden darf
const FERIEN = 'web/data/ferien/';
const years = (await readdir(new URL(FERIEN, ROOT))).filter(f => /^\d{4}\.json$/.test(f)).sort();
const tables = await Promise.all(years.map(async f => { const { year, periods } = JSON.parse(await readFile(new URL(FERIEN + f, ROOT), 'utf8')); return [year, periods]; }));
await put('extension/ferien.js', `// GENERIERT aus ${FERIEN} – nicht bearbeiten! Danach: node scripts/sync-core.mjs
(function (root) { root.StayMatchFerien = ${JSON.stringify(Object.fromEntries(tables))}; })(typeof window !== 'undefined' ? window : globalThis);
`, FERIEN);
if (bad) process.exit(1);
if (check) console.log('✓ Kopien aktuell');
