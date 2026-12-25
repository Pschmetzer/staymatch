// iPhone mit Home-Indikator: die Sticky-Leiste der App hält Abstand. env() wirkt nur mit viewport-fit=cover.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const file of ['app.html', 'en/app.html']) {
  test(`${file}: viewport-fit=cover und safe-area-Abstände`, () => {
    const read = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
    const h = read(file) + read('app.css');
    assert.match(h, /<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*">/);
    assert.match(h, /\.stickybar \{ position:sticky; bottom:0;[^}]*calc\(8px \+ env\(safe-area-inset-bottom\)\)/);
    assert.match(h, /\bbody \{[^}]*env\(safe-area-inset-right\)[^}]*env\(safe-area-inset-left\)/);
    assert.match(h, /\.stickybar \{ position:static; padding-bottom:8px; \}/); // nicht klebend: keine Lücke im Formular
  });
}
