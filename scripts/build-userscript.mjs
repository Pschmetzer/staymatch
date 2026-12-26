// Baut die Userscript-Ausgabe (R7-706) für Tampermonkey oder Violentmonkey aus denselben Dateien wie die Erweiterung.
// Seiten und Reihenfolge stehen in extension/manifest.json. Ergebnis: build/staymatch.user.js (nicht minifiziert, lesbar).
// Aufruf: node scripts/build-userscript.mjs   (OUT=<Ordner> ändert das Ziel)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.OUT ? resolve(process.env.OUT) : join(root, 'build');
const ext = f => readFileSync(join(root, 'extension', f), 'utf8');
const manifest = JSON.parse(ext('manifest.json'));
const [airbnb, bridge] = manifest.content_scripts;
const bridgeUrls = bridge.matches.filter(u => !u.startsWith('http://localhost')); // localhost nur zum Entwickeln
const names = JSON.parse(ext('_locales/de/messages.json'));

const header = [
  ['name', 'StayMatch'],
  ['namespace', 'https://staymatch.pro'],
  ['version', manifest.version],
  ['description', names.extDesc.message],
  ['license', 'MIT'],
  ...[...airbnb.matches, ...bridgeUrls].map(u => ['match', u]),
  ...airbnb.exclude_matches.map(u => ['exclude', u]),
  ...['GM_getValue', 'GM_setValue', 'GM_listValues', 'GM_deleteValue'].map(g => ['grant', g]),
  ['run-at', 'document-idle'],
  ['noframes', ''],
].map(([k, v]) => `// @${k.padEnd(12)} ${v}`.trimEnd());

const hosts = bridgeUrls.map(u => new URL(u.replace('*', '')).hostname);
const body = [
  readFileSync(join(root, 'scripts', 'handy', 'userscript-shim.js'), 'utf8'),
  `if (${JSON.stringify(hosts)}.includes(location.hostname)) {\n${bridge.js.map(ext).join('\n;\n')}\n} else {\n${airbnb.js.map(f => `// ---------- ${f} ----------\n${ext(f)}`).join('\n;\n')}\n}`,
].join('\n');

mkdirSync(OUT, { recursive: true });
const out = `// ==UserScript==\n${header.join('\n')}\n// ==/UserScript==\n// GENERIERT aus extension/ (scripts/build-userscript.mjs) – nicht bearbeiten.\n(function () {\n'use strict';\n${body}\n})();\n`;
writeFileSync(join(OUT, 'staymatch.user.js'), out);
console.log(`staymatch.user.js (${Math.round(out.length / 1024)} KB)`);
