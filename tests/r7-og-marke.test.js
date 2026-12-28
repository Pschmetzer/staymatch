// R7-299: Das Vorschaubild zeigt dasselbe Beispiel wie der Hero und ist als Beispiel gekennzeichnet.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('og-Vorlagen: Werte wie im Hero, als Beispiel gekennzeichnet (R7-299)', () => {
  for (const [tpl, page, label] of [['og.html', 'index.html', 'Beispiel'], ['og-en.html', 'en.html', 'Example']]) {
    const og = read(`scripts/og/${tpl}`);
    const hero = [...read(`web/${page}`).matchAll(/<b>\d\. ([^<]+)<\/b><span class="sc">(\d+)</g)].map((m) => [m[1], m[2]]);
    const card = [...og.matchAll(/class="row"><div>([^<]+)<small>.*?<\/div><b>(\d+)<\/b>/g)].map((m) => [m[1], m[2]]);
    assert.equal(hero.length, 3, page);
    assert.deepEqual(card, hero, tpl);
    assert.ok(og.includes(`<em>${label}</em>`), tpl);
  }
});

test('Ein Logo: Navigation und Vorschaubild zeigen Kreis und Haus aus favicon.svg (R7-300)', () => {
  const house = read('web/favicon.svg').match(/<path d="([^"]+)"/)[1];
  const logo = `<path d="${house}"/></svg></i>StayMatch`;
  for (const f of ['web/index.html', 'web/en.html', 'web/app.html', 'web/en/app.html', 'web/vergleich.html', 'web/en/compare.html', 'scripts/og/og.html', 'scripts/og/og-en.html']) assert.ok(read(f).includes(logo), f);
  for (const f of ['web/site.css', 'web/app.css', 'scripts/og/og.html']) assert.match(read(f), /\.logo i ?\{[^}]*border-radius: ?50%/, f);
});

test('Eine eigene Markenfarbe, keine Airbnb-Rottöne (R7-301)', () => {
  assert.match(read('web/favicon.svg'), /fill="#5b47d6"/);
  const files = ['scripts/og/og.html', 'scripts/og/og-en.html'];
  for (const dir of ['web', 'web/en', 'extension']) {
    for (const f of fs.readdirSync(path.join(__dirname, '..', dir))) if (/\.(css|html|js|svg)$/.test(f)) files.push(`${dir}/${f}`);
  }
  for (const f of files) {
    const s = read(f).replace(/const POI_COLORS = \{[^}]*\};/, ''); // Kategoriefarbe der Karten-Punkte, nicht die Marke
    assert.doesNotMatch(s, /(#|%23)(ff385c|d70466|e61e4d|e0475b|ee6074|ff5a5f|c22f45|c2334f|c9354f|d1344a|c2185b|ff5c8a)\b/i, f);
  }
});
