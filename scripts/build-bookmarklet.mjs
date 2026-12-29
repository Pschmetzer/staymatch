// Baut das Lesezeichen (R7-705) aus demselben Code wie die Erweiterung: core.js, i18n.js, parse.js, rank.js plus die Texte, die sie brauchen.
// Ergebnis: build/staymatch-bookmarklet.txt (eine javascript:-Adresse). Braucht esbuild aus tests/: npm ci --prefix tests --ignore-scripts
// Aufruf: node scripts/build-bookmarklet.mjs   (OUT=<Ordner> ändert das Ziel)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.OUT ? resolve(process.env.OUT) : join(root, 'build');
const require = createRequire(join(root, 'tests', 'noop.js'));
let esbuild;
try { esbuild = require('esbuild'); } catch { console.error('esbuild fehlt: npm ci --prefix tests --ignore-scripts'); process.exit(1); }

const ext = f => readFileSync(join(root, 'extension', f), 'utf8');
const I18n = require(join(root, 'extension', 'i18n.js')); // lädt in Node die Wörterbücher mit
const texts = I18n.LANGS.map(l => {
  const dict = Object.fromEntries(Object.entries(I18n.DICT[l]).filter(([k]) => /^(rank|bm)\./.test(k)));
  return `globalThis.StayMatchI18n.add(${JSON.stringify(l)}, ${JSON.stringify(dict)});`;
}).join('\n');
// In eine Funktion gepackt und danach aufgeräumt: nichts bleibt global in der Seite stehen
const source = `(function () {\n${[ext('core.js'), ext('i18n.js'), texts, ext('parse.js'), ext('rank.js'), readFileSync(join(root, 'scripts', 'handy', 'bookmarklet-ui.js'), 'utf8')].join('\n;\n')}\nfor (const n of ['Core', 'I18n', 'Parse', 'Rank']) delete globalThis['StayMatch' + n];\n})();`;
const code = esbuild.transformSync(source, { minify: true, legalComments: 'none', target: 'safari15', charset: 'utf8' }).code.trim();
mkdirSync(OUT, { recursive: true });
const url = 'javascript:' + encodeURIComponent(code);
writeFileSync(join(OUT, 'staymatch-bookmarklet.txt'), url + '\n');
console.log(`staymatch-bookmarklet.txt (${Math.round(url.length / 1024)} KB)`);
