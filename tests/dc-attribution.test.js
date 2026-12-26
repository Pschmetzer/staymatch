// IDEEN 167: OSM-Quellenangabe auch im Ergebnis-Export (kopierter Text, Druckansicht; Bildkarte: r10-viertel-features)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const web = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('kopierter Text nennt OpenStreetMap mit © und Lizenz, mit und ohne Datenstand', () => {
  const list = [{ name: 'Gràcia', group: { total: 80 }, centerDist: 1000, nearest: { transit: 200 }, norm: {} }];
  for (const stamp of ['', '01.01.2027']) for (const md of [false, true])
    assert.match(SM.areasText(list, { city: 'Barcelona', stamp, md, questions: false }), /© OpenStreetMap-Mitwirkende \(ODbL\)/);
});

test('die Druckansicht zeigt die Quelle, obwohl sie die Fußzeile ausblendet', () => {
  assert.match(web('app.html'), /<p class="printsrc">Daten: © OpenStreetMap-Mitwirkende \(ODbL\)<\/p>/);
  assert.match(web('en/app.html'), /<p class="printsrc">Data: © OpenStreetMap contributors \(ODbL\)<\/p>/);
  assert.match(web('app.css'), /@media print \{\s*\.printsrc \{ display:block; \}/);
});
