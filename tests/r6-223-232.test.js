'use strict';
// R6-223 bis R6-232: Barrierefreiheit, Theme, Gehzeit, Daten und Ladezeit im Viertel-Finder
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');

test('R6-223: #whatif wird nur bei geändertem Text gesetzt und schweigt beim Tippen', () => {
  const js = web('app.js');
  assert.match(js, /if \(el\.smHtml === html && el\.innerHTML\) return;/);
  assert.match(js, /setAttribute\('aria-live', typingName \? 'off' : 'polite'\)/);
  for (const f of ['app.html', 'en/app.html']) assert.match(web(f), /id="whatif" aria-live="polite" aria-atomic="true"/);
});

test('R6-224: #status und Veto-Warnung werden nur bei neuem Inhalt beschrieben', () => {
  const js = web('app.js');
  assert.match(js, /const say = \(el, txt\) => \{ if \(el\.textContent !== txt\) el\.textContent = txt; \};/);
  assert.match(js, /say\(\$\('status'\), t\('\{a\} Viertel und \{p\} Orte ausgewertet\.'/);
  assert.match(js, /say\(el\.querySelector\('\[data-warn\]'\)/);
});

test('R6-225: Kontrastmodus macht Balken, Punkte und Plaketten sichtbar', () => {
  for (const f of ['app.html', 'en/app.html']) {
    const css = /@media \(forced-colors: active\) \{[\s\S]*?\.result \.score[^}]*\} \}/.exec(web(f))[0];
    assert.match(css, /\.bar i \{ forced-color-adjust:none; background:Highlight !important; \}/);
    for (const sel of ['.bar {', '.badge {', '.chip.low', '.dot']) assert.ok(css.includes(sel), sel);
  }
});

test('R6-226: Theme Hell, Dunkel oder System mit theme-color je Modus', () => {
  const run = (stored, systemDark) => {
    const meta = {}, root = { dataset: {} }, ls = new Map(stored ? [['sm_theme', stored]] : []), listeners = [];
    const media = { matches: systemDark, addEventListener: (e, f) => listeners.push(f) };
    const window = { matchMedia: () => media };
    new Function('window', 'matchMedia', 'document', 'localStorage', web('theme-app.js'))(window, window.matchMedia,
      { documentElement: root, querySelector: () => meta }, { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v) });
    return { window, root, meta, ls, flip: v => { media.matches = v; listeners.forEach(f => f()); } };
  };
  assert.equal(run(null, true).root.dataset.theme, 'light'); // Standard bleibt Hell
  assert.equal(run('dark', false).meta.content, '#0b0b0d');
  const s = run('system', true);
  assert.equal(s.root.dataset.theme, 'dark');
  s.flip(false);
  assert.equal(s.root.dataset.theme, 'light'); assert.equal(s.meta.content, '#ffffff');
  s.window.smTheme.set('dark');
  assert.equal(s.ls.get('sm_theme'), 'dark'); s.flip(false); assert.equal(s.root.dataset.theme, 'dark');
});
