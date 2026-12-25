// R7-737: Arbeitsblatt Fairness. Die Lösungen müssen zur echten Gruppenwertung passen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');

test('Arbeitsblatt DE/EN: Lösungstabelle rechnet wie groupScore (0,6 Minimum + 0,4 Schnitt)', () => {
  for (const f of ['arbeitsblatt.html', 'en/worksheet.html']) {
    const h = fs.readFileSync(path.join(web, f), 'utf8');
    const sol = h.slice(h.indexOf('<details>'));
    const rows = [...sol.matchAll(/<tr><th scope="row">[^<]+<\/th>((?:<td>\d+<\/td>){6})<\/tr>/g)].map(m => m[1].match(/\d+/g).map(Number));
    assert.equal(rows.length, 4, f);
    for (const [a, b, c, avg, min, mix] of rows) {
      assert.equal(avg, (a + b + c) / 3);
      assert.equal(min, Math.min(a, b, c));
      assert.equal(mix, Math.round(0.6 * min + 0.4 * avg));
    }
    assert.ok(h.indexOf('<td></td>') < h.indexOf('<details>'), f + ': Arbeitsblatt selbst ist leer');
  }
  assert.match(fs.readFileSync(path.join(web, 'scoring.js'), 'utf8'), /fairness = 0\.6/);
});
