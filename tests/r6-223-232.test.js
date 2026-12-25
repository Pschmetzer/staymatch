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
