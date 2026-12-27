// „Was ist neu“ (web/neu.html) wird aus CHANGELOG.md erzeugt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const load = () => import('../scripts/build-feed.mjs');

test('web/neu.html passt zum CHANGELOG und ist auf beiden Startseiten verlinkt', async () => {
  const { renderNews } = await load();
  assert.equal(read('web/neu.html'), renderNews(read('CHANGELOG.md')), 'web/neu.html veraltet: node scripts/build-feed.mjs');
  for (const f of ['web/index.html', 'web/en.html']) assert.match(read(f), /href="\/neu"/, f);
});

test('Gleiche Abschnitte werden zusammengelegt, Backlog-Nummern fallen weg, HTML bleibt Text', async () => {
  const { renderNews } = await load();
  const out = renderNews('## [Unveröffentlicht] - 2026-01-02\n\n### A (R7-1 bis R7-3)\n- <img>\n\n## [Unveröffentlicht] - 2026-01-02\n\n### B (IDEEN 5)\n- zwei\n\n## [1.0.0] - 2026-01-01\n\n- eins\n');
  assert.equal(out.match(/<h2>/g).length, 2);
  assert.match(out, /<h3>A<\/h3>/);
  assert.match(out, /<h3>B<\/h3>/);
  assert.match(out, /Version 1\.0\.0 \(01\.01\.2026\)/);
  assert.ok(out.includes('&lt;img&gt;') && !out.includes('<img>'));
});
