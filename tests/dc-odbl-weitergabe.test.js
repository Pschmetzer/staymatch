// IDEEN 384 (ODbL): Seiten hinter Teilen-Links und der JSON-Export des Plugins nennen die Quelle
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('Ziele der Teilen-Links nennen OpenStreetMap mit Lizenz', () => {
  for (const f of ['web/app.html', 'web/en/app.html', 'web/vergleich.html', 'web/en/compare.html']) {
    const s = read(f);
    assert.match(s, /openstreetmap\.org\/copyright/, f);
    if (/vergleich|compare/.test(f)) assert.match(s, /ODbL/, f); // die App verlinkt dafür die OSM-Lizenzseite
  }
});

test('JSON-Export nennt die Quelle, sobald Viertel aus der Reise dabei sind', () => {
  assert.match(read('extension/popup.js'), /tr\?\.areas\?\.length \? \{ attribution: 'Areas: © OpenStreetMap contributors \(ODbL\)/);
});
