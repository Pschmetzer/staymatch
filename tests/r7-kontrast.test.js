// R7: Farb-Token der Startseite (DE/EN) und der Rechtsseiten erfüllen WCAG-Kontraste in Hell und Dunkel.
// Text 4,5:1 auf --bg und --bg2, Bedienelement-Ränder (--line2, --field) 3:1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const read = (f) => fs.readFileSync(path.join(web, f), 'utf8');

const lum = (hex) => {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
};
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const vars = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\b/g)].map((m) => [m[1], m[2]]));

function themes(html) {
  const dark = vars(/:root\s*\{([^}]*)\}/.exec(html)[1]);
  const light = { ...dark, ...vars(/:root\[data-theme="light"\]\s*\{([^}]*)\}/.exec(html)[1]) };
  const sys = { ...dark, ...vars(/@media \(prefers-color-scheme: light\)\s*\{\s*:root:not\(\[data-theme="dark"\]\)\s*\{([^}]*)\}/.exec(html)[1]) };
  return { dark, light, sys };
}

function checkTheme(name, t) {
  for (const bg of ['bg', 'bg2']) {
    for (const fg of ['text', 'muted', 'dim', 'good', 'warn']) {
      const r = ratio(t[fg], t[bg]);
      assert.ok(r >= 4.5, `${name}: --${fg} ${t[fg]} auf --${bg} ${t[bg]} nur ${r.toFixed(2)}:1`);
    }
    for (const ui of ['line2', 'field']) {
      if (!t[ui]) continue;
      const r = ratio(t[ui], t[bg]);
      assert.ok(r >= 3, `${name}: --${ui} ${t[ui]} auf --${bg} ${t[bg]} nur ${r.toFixed(2)}:1 (Bedienelement braucht 3:1)`);
    }
  }
}

for (const f of ['index.html', 'en.html']) {
  test(`${f}: Farb-Token erfüllen die Kontraste in Hell, Dunkel und System-Hell`, () => {
    const t = themes(read('site.css')); // CSS liegt seit R8 in site.css (gemeinsam für DE und EN)
    for (const [n, v] of Object.entries(t)) checkTheme(`${f} ${n}`, v);
  });
}

test('index.html und en.html haben dieselben Farb-Token', () => {
  for (const f of ['index.html', 'en.html']) assert.ok(read(f).includes('href="site.css"') && !read(f).includes('<style>'), `${f}: nutzt site.css statt eigenem CSS`);
  assert.ok(themes(read('site.css')).light.bg);
});

test('legal.css: Text-Token erfüllen 4,5:1 in Hell und Dunkel', () => {
  const css = read('legal.css');
  for (const block of [...css.matchAll(/:root[^{]*\{([^}]*--bg[^}]*)\}/g)].map((m) => vars(m[1]))) {
    for (const fg of ['text', 'muted', 'warn']) if (block[fg] && block.bg) {
      const r = ratio(block[fg], block.bg);
      assert.ok(r >= 4.5, `legal.css: --${fg} ${block[fg]} auf ${block.bg} nur ${r.toFixed(2)}:1`);
    }
  }
});

module.exports = { ratio };

test('Weißer Text auf Akzentflächen (404-Knopf, .cta der Stadtseiten) hat 4,5:1 in Hell und Dunkel (R6-405)', () => {
  const css = read('legal.css'), page = read('404.html');
  const light = vars(/:root\{([^}]*)\}/.exec(css)[1]).accent;
  const bg = (src, re) => re.exec(src)[1];
  for (const [name, color] of [['hell', light], ['404 dunkel', bg(page, /\[data-theme="dark"\] \.row a\.main\{background:(#\w+)/)], ['.cta dunkel', bg(css, /\[data-theme="dark"\] \.cta:not\(\.alt\)\{background:(#\w+)/)]]) {
    assert.ok(ratio('#fff', color) >= 4.5, `${name}: weiß auf ${color} nur ${ratio('#fff', color).toFixed(2)}:1`);
  }
});

test('favicon.svg bekommt in dunklen Tab-Leisten einen hellen Rand (R7-356)', () => {
  assert.match(read('favicon.svg'), /@media \(prefers-color-scheme: dark\)\{circle\{stroke:#fff/);
});

test('Viertel-Finder nutzt dasselbe Favicon wie die übrigen Seiten (R7-356)', () => {
  for (const f of ['app.html', 'en/app.html']) assert.ok(read(f).includes('<link rel="icon" href="/favicon.svg" type="image/svg+xml">'), f);
});
