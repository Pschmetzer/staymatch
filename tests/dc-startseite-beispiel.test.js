// IDEEN 692: „Beispiel ansehen“ auf beiden Startseiten ist ein fertiger Barcelona-Link mit vorab geladenen Daten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const web = path.join(__dirname, '..', 'web');
const read = f => fs.readFileSync(path.join(web, f), 'utf8');

for (const [file, app, name] of [['index.html', '/app', 'Du'], ['en.html', '/en/app', 'You']]) {
  test(`${file}: Beispiel-Link lädt Barcelona, ohne eigene Wünsche zu ändern`, () => {
    const m = read(file).match(/id="example" href="([^"#]+)#t=([^"]+)"/);
    assert.ok(m, 'Link fehlt');
    assert.equal(m[1], app);
    const s = SM.shareDecode(m[2]);
    assert.equal(s.form.c, 'Barcelona');
    assert.deepEqual(s.people.map(p => [p.name, p.type]), [[name, 'sights']]);
    assert.equal(s.form.i, ''); // ohne Datum: veraltet nie
    assert.equal(s.wishes, null);
  });
}

test('Barcelona ist vorab geladen', () => {
  const file = JSON.parse(read('data/index.json')).barcelona;
  assert.ok(file && fs.existsSync(path.join(web, 'data', file.split('?')[0])));
});
