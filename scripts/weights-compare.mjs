// Vorher/Nachher-Beispiele für einen Vorschlag, die Gewichte zu ändern (R7-745, Ablauf in CONTRIBUTING.md).
// Aufruf: node scripts/weights-compare.mjs rating=0.25 price=0.15   (Ausgabe: Markdown für das Issue)
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

// Erfundene Unterkünfte, je eine mit anderer Stärke; keine echten Inserate
const AREAS = [{ name: 'A', total: 80, lat: 0, lon: 0 }, { name: 'B', total: 40, lat: 0, lon: 1 }];
const CTX = { people: 2, nights: 4, budget: 600, areas: AREAS };
export const EXAMPLES = [
  ['Tolles Viertel, mäßige Sterne', { id: '1', lat: 0, lon: 0, rating: 4.5, reviewCount: 120, totalPrice: 560, isTotal: true, beds: 1 }],
  ['Top bewertet, schwaches Viertel', { id: '2', lat: 0, lon: 1, rating: 4.95, reviewCount: 300, totalPrice: 560, isTotal: true, beds: 1 }],
  ['Günstig, wenige Bewertungen', { id: '3', lat: 0, lon: 1, rating: 4.8, reviewCount: 4, totalPrice: 320, isTotal: true, beds: 1 }],
  ['Über dem Budget, sonst stark', { id: '4', lat: 0, lon: 0, rating: 4.9, reviewCount: 200, totalPrice: 760, isTotal: true, beds: 2 }],
];

// Wertet die Beispiele mit den heutigen und mit den vorgeschlagenen Basisgewichten
export function compare(changes) {
  for (const [k, v] of Object.entries(changes)) {
    if (!Object.hasOwn(R.WEIGHTS, k)) throw new Error(`Unbekanntes Gewicht „${k}“ (bekannt: ${Object.keys(R.WEIGHTS).join(', ')})`);
    if (!Number.isFinite(v) || v < 0) throw new Error(`Gewicht „${k}“ braucht eine Zahl ab 0`);
  }
  const score = () => EXAMPLES.map(([, l]) => R.scoreListing(l, CTX).score);
  const old = { ...R.WEIGHTS }, before = score();
  let after;
  try { Object.assign(R.WEIGHTS, changes); after = score(); } finally { Object.assign(R.WEIGHTS, old); }
  return EXAMPLES.map(([label], i) => ({ label, before: before[i], after: after[i] }));
}

export function markdown(changes) {
  const list = Object.entries(changes).map(([k, v]) => `${k}: ${R.WEIGHTS[k]} → ${v}`).join(', ');
  const rows = compare(changes).map(r => `| ${r.label} | ${r.before} | ${r.after} |`);
  return [`Vorschlag: ${list}`, '', 'Erfundene Beispiele (2 Personen, 4 Nächte, Budget 600):', '', '| Beispiel | vorher | nachher |', '| --- | ---: | ---: |', ...rows].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const changes = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.split('='); return [k, v ? Number(v) : NaN]; }));
  if (!Object.keys(changes).length) { console.error('Aufruf: node scripts/weights-compare.mjs rating=0.25 price=0.15'); process.exit(1); }
  try { console.log(markdown(changes)); } catch (e) { console.error(e.message); process.exit(1); }
}
