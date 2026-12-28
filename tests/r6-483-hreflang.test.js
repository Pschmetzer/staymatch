// R6-483: hreflang ist gegenseitig: jede Seite nennt sich selbst, ihr Gegenstück und x-default, und beide nennen dasselbe.
const test = require('node:test');
const assert = require('node:assert/strict');
const { pages } = require('./helpers/seiten.js');

test('hreflang: selbst, andere Sprache und x-default, auf beiden Seiten gleich', () => {
  const all = pages();
  const byUrl = new Map(all.map(p => [p.url, p]));
  const set = p => p.hreflang.map(([l, u]) => `${l} ${u}`).sort();
  const withAlternates = all.filter(p => p.hreflang.length);
  assert.ok(withAlternates.length > 40, `nur ${withAlternates.length} Seiten mit hreflang`);
  for (const p of withAlternates) {
    const alt = Object.fromEntries(p.hreflang);
    assert.deepEqual(Object.keys(alt).sort(), ['de', 'en', 'x-default'], `${p.file}: de, en und x-default je einmal`);
    assert.equal(p.hreflang.length, 3, `${p.file}: doppelte Einträge`);
    const lang = /<html lang="([a-z]+)/.exec(p.html)[1];
    assert.equal(alt[lang], p.url, `${p.file}: nennt sich nicht selbst als ${lang}`);
    assert.equal(alt['x-default'], alt.de, `${p.file}: x-default ist die deutsche Fassung`);
    for (const url of [alt.de, alt.en]) {
      const other = byUrl.get(url);
      assert.ok(other, `${p.file}: ${url} gibt es nicht`);
      assert.deepEqual(set(other), set(p), `${p.file} und ${other.file} nennen verschiedene Fassungen`);
    }
  }
});
