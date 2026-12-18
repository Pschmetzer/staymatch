// IDEEN Nr. 615: Gibt es die Airbnb-Datenquellen noch? Von Hand oder per Zeitplan gegen eine echte Suchseite laufen lassen.
// Aufruf: node scripts/check-airbnb-live.mjs <Adresse oder HTML-Datei>   (jsdom: npm ci --prefix tests)
// Gibt nur Zahlen und Stichworte aus (wie P.diagnose), nie Seiteninhalt. Ende 1, wenn der Parser nichts liest:
// dann hat Airbnb die Seite umgebaut und das Plugin bricht unbemerkt. Läuft nicht in CI (kein Zugriff auf Airbnb, nichts wird von selbst abgerufen).
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const arg = process.argv[2];
if (!arg) { console.error('Aufruf: node scripts/check-airbnb-live.mjs <https://www.airbnb.de/s/…/homes | datei.html>'); process.exit(2); }
let JSDOM;
try { ({ JSDOM } = require('../tests/node_modules/jsdom')); } catch { console.error('jsdom fehlt: npm ci --prefix tests'); process.exit(2); }
let html, url = 'https://www.airbnb.de/s/x/homes';
if (/^https:\/\//.test(arg)) {
  if (!/^https:\/\/([\w-]+\.)*airbnb\.[a-z.]+\//.test(arg)) { console.error('Nur Airbnb-Adressen.'); process.exit(2); }
  const r = await fetch(arg, { headers: { 'accept-language': 'de' }, redirect: 'follow' });
  html = await r.text(); url = arg;
  if (!r.ok) { console.error(`HTTP ${r.status}`); process.exit(1); }
} else html = await readFile(arg, 'utf8');
const win = new JSDOM(html, { url }).window;
// jsdom kennt innerText nicht: Zeilenumbrüche an Blockgrenzen, wie der Browser sie liefert
const BLOCK = /^(DIV|P|LI|UL|TR|H[1-6]|SECTION|ARTICLE|BR)$/;
const walk = n => n.nodeType === 3 ? n.textContent : n.nodeType === 1 && !/^(SCRIPT|STYLE)$/.test(n.tagName)
  ? (BLOCK.test(n.tagName) ? '\n' : '') + [...n.childNodes].map(walk).join('') + (BLOCK.test(n.tagName) ? '\n' : '') : '';
Object.defineProperty(win.HTMLElement.prototype, 'innerText', { get() { return walk(this).replace(/\n+/g, '\n').trim(); }, configurable: true });
require('../extension/parse.js');
const P = globalThis.StayMatchParse;
const doc = win.document, d = P.diagnose(doc), l = P.parseSearch(doc), q = P.quality(l);
const checks = [
  ['State (staysSearch)', d.stateFound], ['Karten (card-container)', d.cards > 0 && !d.cardsFallback],
  ['Unterkünfte gelesen', l.length > 0], ['Koordinaten', l.length > 0 && q.noCoords < l.length],
  ['Preise', l.length > 0 && q.noPrice < l.length],
  ['Test-IDs listing-card-title / price-availability-row', !!doc.querySelector('[data-testid="listing-card-title"]') && !!doc.querySelector('[data-testid="price-availability-row"]')],
];
console.log(JSON.stringify({ diagnose: d, quality: q }));
let bad = 0;
for (const [name, ok] of checks) { console.log(`${ok ? '✓' : '✗'} ${name}`); if (!ok) bad++; }
if (!l.length) bad = 99;
process.exit(bad ? 1 : 0);
