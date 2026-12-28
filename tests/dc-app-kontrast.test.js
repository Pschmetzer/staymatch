// I-139: Text-Farben in /app erreichen 4,5:1 auf allen Flächen, in Hell, Dunkel und beim Drucken (auch aus Dunkel).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.css'), 'utf8');
const vars = re => { const m = re.exec(css); assert.ok(m, `CSS-Block fehlt: ${re}`); return Object.fromEntries([...m[1].matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\b/g)].map(x => [x[1], x[2]])); };
const lum = hex => {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  return [0, 2, 4].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const dark = vars(/\n:root \{ (--bg:[^}]*)\}/);
const light = { ...dark, ...vars(/\n:root\[data-theme="light"\] \{ (color-scheme[^}]*)\}/) };
const print = vars(/:root, :root\[data-theme\] \{([^}]*)\}/);

for (const [name, v] of Object.entries({ dunkel: dark, hell: light, 'Druck aus Dunkel': { ...dark, ...print }, 'Druck aus Hell': { ...light, ...print } })) {
  test(`app.css ${name}: Text auf Flächen mindestens 4,5:1`, () => {
    const low = [];
    for (const fg of ['text', 'muted', 'dim', 'good', 'warn', 'err', 'accent'])
      for (const bg of ['bg', 'bg2', 'card']) if (!(ratio(v[fg], v[bg]) >= 4.5)) low.push(`--${fg} ${v[fg]} auf --${bg} ${v[bg]}: ${ratio(v[fg], v[bg]).toFixed(2)}:1`);
    assert.deepEqual(low, []);
  });
}
