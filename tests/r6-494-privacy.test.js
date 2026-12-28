// R6-494: PRIVACY.md und web/datenschutz.html nennen dieselben Fakten, und die stimmen mit Code und Daten überein.
// Speicherschlüssel und gleiche Sätze vergleicht PR #201 (tests/r6-337-datenschutz.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../web/core.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const docs = { 'PRIVACY.md': read('PRIVACY.md'), 'web/datenschutz.html': read('web/datenschutz.html') };
const data = [...new Set(Object.values(JSON.parse(read('web/data/index.json'))))];

test('R6-494: beide Fassungen nennen genau die Overpass-Server aus core.js', () => {
  const want = C.OVERPASS_SERVERS.map(s => new URL(s).hostname).sort();
  for (const [file, text] of Object.entries(docs)) {
    const named = new Set(text.match(/\b(?:overpass[a-z0-9-]*\.[a-z0-9.-]*[a-z]|[a-z0-9-]+\.[a-z0-9.-]*overpass[a-z0-9.-]*[a-z])\b/g));
    assert.deepEqual([...named].sort(), want, file);
  }
});

test('R6-494: Städtezahl und Städteliste passen zu data/index.json', () => {
  const cities = data.map(f => JSON.parse(read(`web/data/${f}`)).city).sort();
  assert.match(docs['PRIVACY.md'], new RegExp(`Vorab geladene Städte \\([^)]*derzeit ${cities.length}\\)`), 'PRIVACY.md: Zahl');
  const m = /Für (\d+) Städte \(([^)]+)\)/.exec(docs['web/datenschutz.html']);
  assert.ok(m, 'datenschutz.html: Städteliste fehlt');
  assert.equal(+m[1], cities.length, 'datenschutz.html: Zahl');
  assert.deepEqual(m[2].split(', ').sort(), cities);
});

test('R6-494: gleiches Stand-Datum', () => {
  const [md, html] = Object.entries(docs).map(([file, text]) => {
    const m = /Stand: (\d\d\.\d\d\.\d{4})/.exec(text);
    assert.ok(m, `${file}: Stand fehlt`);
    return m[1];
  });
  assert.equal(html, md);
});
