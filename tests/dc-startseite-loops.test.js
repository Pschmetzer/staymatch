// IDEEN 461–463: Loop-Animationen je Schritt, Beispiele „Für wen?“, keine erfundenen Nutzerstimmen
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');

test('jeder Schritt hat eine dekorative Animation, anhaltbar und ohne Text für Screenreader', () => {
  for (const f of ['index.html', 'en.html']) {
    const h = read(f);
    assert.equal((h.match(/<div class="step"><div class="demo d[123]" aria-hidden="true">/g) || []).length, 3, f);
    assert.match(h, /<label class="demo-stop"><input type="checkbox">/, f);
    assert.ok(h.includes('href="demo.css"'), f);
  }
  assert.match(read('demo.css'), /animation-play-state: paused/);
});

test('„Für wen?“ nennt Junggesellenabschied, Städtetrip, Familie und Offsite, ohne Zitate', () => {
  for (const [f, names, note] of [['index.html', ['Junggesellenabschied', 'Städtetrip', 'Familie', 'Firmen-Offsite'], 'Keine echten Nutzerstimmen'],
    ['en.html', ['Stag or hen party', 'city break', 'Family', 'Company offsite'], 'Not real user quotes']]) {
    const s = /<section[^>]*id="fuer-wen">[\s\S]*?<\/section>/.exec(read(f))[0];
    for (const n of names) assert.ok(s.includes(n), `${f}: ${n}`);
    assert.ok(s.includes(note), `${f}: ${note}`);
    assert.ok(!/<blockquote|<q>/.test(read(f)), `${f}: Zitat`);
  }
});
