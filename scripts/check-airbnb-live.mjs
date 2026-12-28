// IDEEN Nr. 615: Gibt es die Airbnb-Datenquellen noch? Von Hand oder per Zeitplan gegen eine echte Suchseite laufen lassen.
// Aufruf: node scripts/check-airbnb-live.mjs <Adresse oder HTML-Datei>   (jsdom: npm ci --prefix tests)
// price_max in der Adresse: je Nacht oder für den Aufenthalt? (IDEEN 618; gespeicherte Seite mit --url <Adresse>)
// ne_lat/sw_lng + search_by_map in der Adresse: liegen die Treffer im Ausschnitt? (IDEEN 619)
// Unterkunftsseiten (Adresse mit /rooms/ oder Datei mit --room): liefern sie noch JSON-LD mit aggregateRating und geo? (IDEEN 622)
// Gibt nur Zahlen und Stichworte aus (wie P.diagnose), nie Seiteninhalt. Ende 1, wenn der Parser nichts liest:
// dann hat Airbnb die Seite umgebaut und das Plugin bricht unbemerkt. Läuft nicht in CI (kein Zugriff auf Airbnb, nichts wird von selbst abgerufen).
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const args = process.argv.slice(2), roomFlag = args.includes('--room');
// --url: die Adresse, unter der eine gespeicherte Seite geöffnet war (für price_max und Kartenausschnitt)
const at = args.indexOf('--url'), savedUrl = at >= 0 ? args.splice(at, 2)[1] : null;
const arg = args.find(a => a !== '--room');
if (!arg) { console.error('Aufruf: node scripts/check-airbnb-live.mjs <https://www.airbnb.de/s/…/homes | datei.html>'); process.exit(2); }
let JSDOM;
try { ({ JSDOM } = require('../tests/node_modules/jsdom')); } catch { console.error('jsdom fehlt: npm ci --prefix tests'); process.exit(2); }
let html, url = savedUrl || 'https://www.airbnb.de/s/x/homes';
if (/^https:\/\//.test(arg)) {
  // Nur echte Airbnb-Domains (airbnb.<tld>, airbnb.co.<tld>, airbnb.com.<cc>), auch bei jeder Weiterleitung
  const okUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && /^([\w-]+\.)*airbnb\.(com?\.[a-z]{2}|[a-z]{2,3})$/.test(x.hostname); } catch { return false; } };
  if (!okUrl(arg)) { console.error('Nur Airbnb-Adressen.'); process.exit(2); }
  let cur = arg, r;
  for (let hop = 0; ; hop++) {
    r = await fetch(cur, { headers: { 'accept-language': 'de' }, redirect: 'manual' });
    const loc = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!loc) break;
    cur = new URL(loc, cur).href;
    if (hop >= 5 || !okUrl(cur)) { console.error('Weiterleitung nicht auf Airbnb.'); process.exit(2); }
  }
  html = await r.text(); url = cur;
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
// Unterkunftsseite: dieselbe Suche im JSON-LD wie extension/content-listing.js (auch @graph, Komma in der Note)
if (roomFlag || /\/rooms\//.test(new URL(url).pathname)) {
  let ld = null;
  for (const s of win.document.querySelectorAll('script[type="application/ld+json"]')) {
    try { const j = JSON.parse(s.textContent); ld = [].concat(j, j?.['@graph'] || []).find(x => x && (x.aggregateRating || x.geo || x.containsPlace)) || null; } catch {}
    if (ld) break;
  }
  const num = v => Number.isFinite(parseFloat(String(v ?? '').replace(',', '.')));
  const checks = [
    ['JSON-LD (Unterkunft)', !!ld],
    ['aggregateRating.ratingValue', num(ld?.aggregateRating?.ratingValue)],
    ['aggregateRating.ratingCount / reviewCount', num(ld?.aggregateRating?.ratingCount ?? ld?.aggregateRating?.reviewCount)],
    ['geo.latitude / longitude', num(ld?.geo?.latitude) && num(ld?.geo?.longitude)],
  ];
  // IDEEN 621: Buchungsbereich und Preis darin, gelesen wie in extension/content-listing.js.
  // Nur am gerenderten DOM aussagekräftig (im Browser gespeicherte Seite), darum zählt es nicht für den Rückgabewert.
  const book = win.document.querySelector('[data-testid="book-it-default"]');
  const price = P.bookPrice(book?.innerText || '');
  for (const [name, ok] of checks) console.log(`${ok ? '✓' : '✗'} ${name}`);
  console.log(`${book ? '✓' : '✗'} Buchungsbereich book-it-default`);
  console.log(`${price.night != null ? '✓' : '✗'} Nachtpreis darin („120 € Nacht“)`);
  process.exit(checks.every(c => c[1]) ? 0 : 1);
}
const doc = win.document, d = P.diagnose(doc), l = P.parseSearch(doc), q = P.quality(l);
const checks = [
  ['State (staysSearch)', d.stateFound], ['Karten (card-container)', d.cards > 0 && !d.cardsFallback],
  ['Unterkünfte gelesen', l.length > 0], ['Koordinaten', l.length > 0 && q.noCoords < l.length],
  ['Preise', l.length > 0 && q.noPrice < l.length],
  ['Test-IDs listing-card-title / price-availability-row', !!doc.querySelector('[data-testid="listing-card-title"]') && !!doc.querySelector('[data-testid="price-availability-row"]')],
];
console.log(JSON.stringify({ diagnose: d, quality: q }));
// IDEEN 618: hat die Suche price_max und Reisedaten, sagt das Ergebnis, ob die Grenze je Nacht oder für den Aufenthalt gilt.
// 15 % Spielraum, weil Gebühren den gezeigten Preis über die Filtergrenze heben können.
const sp = P.searchParams(url), max = P.searchFilters(url).priceMax;
if (max && sp.nights > 1) {
  const priced = l.filter(x => x.totalPrice != null && !x.monthly);
  const night = priced.filter(x => (x.isTotal ? x.totalPrice / sp.nights : x.totalPrice) <= max * 1.15).length;
  const stay = priced.filter(x => (x.isTotal ? x.totalPrice : x.totalPrice * sp.nights) <= max * 1.15).length;
  const all = n => priced.length >= 5 && n >= priced.length * 0.9;
  const verdict = all(stay) ? 'für den ganzen Aufenthalt' : all(night) && stay < priced.length / 2 ? 'pro Nacht' : 'unklar';
  console.log(`price_max=${max}, Nächte ${sp.nights}: ${night}/${priced.length} je Nacht darunter, ${stay}/${priced.length} gesamt darunter → ${verdict}`);
}
// IDEEN 619: Liegen die Treffer im Kartenausschnitt der Adresse (ne_lat/sw_lng + search_by_map), oder zeigt Airbnb die ganze Stadt?
const map = new URL(url).searchParams, [n, e, s, w] = ['ne_lat', 'ne_lng', 'sw_lat', 'sw_lng'].map(k => parseFloat(map.get(k)));
if (map.get('search_by_map') === 'true' && [n, e, s, w].every(Number.isFinite)) {
  const placed = l.filter(x => x.lat != null && x.lon != null);
  const inside = placed.filter(x => x.lat <= n && x.lat >= s && x.lon <= e && x.lon >= w).length;
  const verdict = placed.length < 5 ? 'unklar' : inside >= placed.length * 0.9 ? 'Ausschnitt wirkt' : 'Airbnb zeigt mehr als den Ausschnitt';
  console.log(`Kartenausschnitt: ${inside}/${placed.length} Treffer darin → ${verdict}`);
}
// IDEEN 616: die vier Test-IDs der Ergebniskarten einzeln (Anzahl auf der Seite). Nur Befund, ändert den Rückgabewert nicht:
// für alle gibt es in extension/parse.js Ersatzwege, und Rohdaten ohne gerendertes DOM haben keine davon.
console.log('Test-IDs: ' + ['card-container', 'listing-card-title', 'listing-card-name', 'price-availability-row']
  .map(id => { const c = doc.querySelectorAll(`[data-testid="${id}"]`).length; return `${c ? '✓' : '✗'} ${id} (${c})`; }).join(', '));
let bad = 0;
for (const [name, ok] of checks) { console.log(`${ok ? '✓' : '✗'} ${name}`); if (!ok) bad++; }
if (!l.length) bad = 99;
process.exit(bad ? 1 : 0);
