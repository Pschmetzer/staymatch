// R6-173: Farbvariablen des Panels: jedes Text/Hintergrund-Paar erreicht in Hell und Dunkel mindestens 4,5:1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'extension', 'content-common.js'), 'utf8');
const vars = block => Object.fromEntries([...block.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\b/g)].map(m => [m[1], m[2]]));
const block = re => { const m = re.exec(css); assert.ok(m, `CSS-Block fehlt: ${re}`); return vars(m[1]); };
const lum = hex => {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  return [0, 2, 4].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const light = block(/\n    \.box \{ position: fixed;([^}]*)\}/);
const themes = {
  hell: light,
  'dunkel (System)': { ...light, ...block(/prefers-color-scheme: dark\) \{ \.box:not\(\.light\) \{([^}]*)\}/) },
  'dunkel (Einstellung)': { ...light, ...block(/\n    \.box\.dark \{([^}]*)\}/) },
};
// Weiße Schrift auf gewählten Knöpfen; die Farbe des Hintergrunds kommt aus der Regel selbst
const selected = /button\.on \{ background: var\(--([\w-]+)\); color: (#[0-9a-fA-F]{3,6})/.exec(css);

for (const [name, v] of Object.entries(themes)) {
  test(`Panel ${name}: Text auf Hintergrund mindestens 4,5:1`, () => {
    assert.ok(selected, 'Regel button.on fehlt');
    const pairs = [...['fg', 'muted', 'warn'].map(fg => [`--${fg}`, v[fg], v.bg]), ['button.on', selected[2], v[selected[1]]]];
    const low = pairs.filter(([, fg, bg]) => !(ratio(fg, bg) >= 4.5)).map(([n, fg, bg]) => `${n} ${fg} auf ${bg}: ${ratio(fg, bg).toFixed(2)}:1`);
    assert.deepEqual(low, []);
  });
}
