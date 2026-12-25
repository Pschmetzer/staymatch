// R7-299: Das Vorschaubild zeigt dasselbe Beispiel wie der Hero und ist als Beispiel gekennzeichnet.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('og-Vorlage: Werte wie im Hero, als Beispiel gekennzeichnet (R7-299)', () => {
  const og = read('scripts/og/og.html');
  const hero = [...read('web/index.html').matchAll(/<b>\d\. ([^<]+)<\/b><span class="sc">(\d+)</g)].map((m) => [m[1], m[2]]);
  const card = [...og.matchAll(/class="row"><div>([^<]+)<small>.*?<\/div><b>(\d+)<\/b>/g)].map((m) => [m[1], m[2]]);
  assert.equal(hero.length, 3);
  assert.deepEqual(card, hero);
  assert.match(og, /<em>Beispiel<\/em>/);
});
