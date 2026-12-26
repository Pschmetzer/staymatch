// R7-264/265: Alte und zweite Adresse dürfen nicht als eigene Seite in Suchmaschinen landen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'vercel.json'), 'utf8'));
const hostOf = (r) => (r.has || []).find((h) => h.type === 'host')?.value;

test('R7-264: nur die alte Vercel-Adresse bekommt X-Robots-Tag noindex, auf jedem Pfad', () => {
  const rules = vercel.headers.filter((r) => r.headers.some((h) => h.key === 'X-Robots-Tag'));
  assert.deepEqual(rules.map(hostOf), ['staymatch-tau.vercel.app']);
  assert.equal(rules[0].source, '/(.*)');
  assert.deepEqual(rules[0].headers, [{ key: 'X-Robots-Tag', value: 'noindex' }]);
});
