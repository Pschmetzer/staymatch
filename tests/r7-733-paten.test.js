// R7-733: Stadt-Paten (scripts/city-stewards.json → Stadtseiten, GitHub-Vorlage)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('Paten: ohne Eintrag ein Aufruf, mit Eintrag Namen; Namen sind reiner Text', async () => {
  const { stewardsHtml } = await import('../scripts/build-city-pages.mjs');
  assert.match(stewardsHtml('Rom', undefined, 'de'), /noch keine Stadt-Paten[\s\S]*template=stadtpate\.yml/);
  assert.match(stewardsHtml('Rome', [], 'en'), /no city steward yet/);
  const h = stewardsHtml('Rom', [{ name: '<b>Kim</b>', github: 'kim-x' }, { name: 'Ali', github: 'a/b?c' }]);
  assert.ok(h.includes('<a href="https://github.com/kim-x" rel="noopener nofollow">&lt;b&gt;Kim&lt;/b&gt;</a>'));
  assert.ok(h.includes('<li>Ali</li>') && !h.includes('a/b?c'));
});

test('Paten: Liste nennt nur vorhandene Städte mit Namen bis 40 Zeichen; jede Seite hat den Abschnitt', () => {
  for (const [city, list] of Object.entries(JSON.parse(read('scripts/city-stewards.json')))) {
    assert.ok(fs.existsSync(path.join(root, 'web', 'data', `${city}.json`)), city);
    for (const p of list) assert.ok(p.name && p.name.length <= 40, city);
  }
  for (const f of ['web/staedte/rom.html', 'web/en/cities/rome.html']) assert.match(read(f), /<section id="paten">/);
  assert.match(read('.github/ISSUE_TEMPLATE/stadtpate.yml'), /required: true/);
});
