// Kopiert den gemeinsamen Code aus shared/ nach web/ und extension/ (mit Kopfzeile; ins Plugin ohne @web-only-Blöcke).
// Vorher kommen die Gewichte je Reisetyp aus shared/weights.json in den @weights-Block von shared/core.js.
// Aufruf: node scripts/sync-core.mjs          → Kopien schreiben
//         node scripts/sync-core.mjs --check  → Fehler, wenn eine Kopie fehlt oder abweicht (CI)
import { readdir, readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
// Jede shared/*.js geht nach web/ und extension/ (R6-474); hier steht nur, was davon abweicht.
// i18n.js und glossary.js nur ins Plugin: die Website lädt sie (noch) nicht, sonst würde totes Gepäck ausgeliefert.
const ONLY = { 'i18n.js': ['extension'], 'glossary.js': ['extension'] };
const check = process.argv.includes('--check');

// Der Hinweis steht in der ersten Kommentarzeile, damit Zeilennummern (Stacktraces, Abdeckung) zu shared/ passen
const withHeader = (f, src) => {
  const head = `// GENERIERT aus shared/${f} – nicht bearbeiten! Änderungen in shared/${f}, dann: node scripts/sync-core.mjs`;
  return src.startsWith('// ') ? `${head} | ${src.slice(3)}` : `${head}\n${src}`;
};

// R6-153: Das Plugin macht keine Netzabfragen; Server-URLs, Abfragen und Viertel-Daten der Website bleiben draußen
const WEB_ONLY = /^[ \t]*\/\/ @web-only-start\n[\s\S]*?^[ \t]*\/\/ @web-only-end\n/gm;
// R7-478: an ihrer Stelle bleiben Leerzeilen, damit die Zeilennummern zu shared/ passen
const forTarget = (src, t) => (t === 'extension' ? src.replace(WEB_ONLY, (block) => block.replace(/[^\n]+/g, '')) : src);

let bad = 0;
const put = async (path, want, from) => {
  const dest = new URL(path, ROOT);
  if (await readFile(dest, 'utf8').catch(() => null) === want) return;
  if (check) { console.error(`✗ ${path} weicht von ${from} ab – node scripts/sync-core.mjs ausführen`); bad++; }
  else { await writeFile(dest, want); console.log(`→ ${path}`); }
};

// Gewichte: shared/weights.json → @weights-Block in shared/core.js (Browser-Skripte können kein JSON nachladen, ohne zu warten)
const WEIGHTS = /(\/\/ @weights-start[^\n]*\n)[\s\S]*?([ \t]*\/\/ @weights-end)/;
const weights = JSON.parse(await readFile(new URL('shared/weights.json', ROOT), 'utf8'));
const core = await readFile(new URL('shared/core.js', ROOT), 'utf8');
const keys = Object.keys(weights.party || {}), cats = [...keys].sort().join();
for (const [type, w] of Object.entries(weights)) {
  if (Object.keys(w).sort().join() !== cats || !Object.values(w).every(v => typeof v === 'number' && v >= -1 && v <= 1)) throw new Error(`shared/weights.json: „${type}“ braucht dieselben Kategorien wie „party“, mit Zahlen von -1 bis 1`);
}
// Kompakt (Größenbudget): eine Liste der Kategorien, je Typ nur die Zahlen in dieser Reihenfolge
const block = `  const WEIGHT_KEYS = '${keys.join(' ')}'.split(' ');
  const WEIGHTS = Object.fromEntries(Object.entries({
${Object.entries(weights).map(([type, w]) => `    ${type}: [${keys.map(k => w[k])}],`).join('\n')}
  }).map(([type, v]) => [type, Object.fromEntries(WEIGHT_KEYS.map((k, i) => [k, v[i]]))]));\n`;
if (!WEIGHTS.test(core)) throw new Error('shared/core.js: @weights-Block fehlt');
const next = core.replace(WEIGHTS, (m, a, b) => a + block + b);
if (next !== core) {
  if (check) { console.error('✗ shared/core.js passt nicht zu shared/weights.json – node scripts/sync-core.mjs ausführen'); bad++; }
  else { await writeFile(new URL('shared/core.js', ROOT), next); console.log('→ shared/core.js'); }
}
for (const f of (await readdir(new URL('shared/', ROOT))).filter((n) => n.endsWith('.js')).sort()) {
  const targets = ONLY[f] || ['web', 'extension'];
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
