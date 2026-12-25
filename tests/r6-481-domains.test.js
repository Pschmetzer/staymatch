// R6-481: Die Liste der getesteten Domains nennt genau die Domains des Manifests, mit Datum oder „–“.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('docs/GETESTETE-DOMAINS.md deckt sich mit extension/manifest.json', () => {
  const manifest = JSON.parse(read('extension/manifest.json')).content_scripts[0].matches.map(m => new URL(m.replace('/*', '/')).hostname.replace(/^www\./, ''));
  const rows = [...read('docs/GETESTETE-DOMAINS.md').matchAll(/^\| (airbnb\.[a-z.]+) \| ([^|]+) \|/gm)];
  assert.deepEqual(rows.map(r => r[1]).sort(), [...manifest].sort());
  for (const [, domain, date] of rows) assert.match(date.trim(), /^(–|\d{4}-\d\d-\d\d)$/, domain);
  assert.ok(read('STORE.md').includes(`Länderliste (${manifest.length} Domains)`), 'STORE.md nennt die falsche Anzahl');
});
