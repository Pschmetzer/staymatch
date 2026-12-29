// R6-284: Barrierefreiheit der App bei jedem Pull Request. axe-core in jsdom prüft Beschriftungen, Rollen, Landmarks und Überschriften;
// Kontrast kann jsdom nicht messen (kein Layout), darum rechnet der zweite Teil ihn aus den Farbvariablen beider Themes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../web/core.js');
const { bootApp, search, until, hasDom, web } = require('./helpers/app-dom.js');

let axeSource = null;
try { axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch {}
const dom = { skip: (!hasDom || !axeSource) && 'jsdom oder axe-core fehlt (npm ci --prefix tests)' };

const wins = [];
test.after(() => wins.forEach(w => w.close()));

const row = (lat, lon, tags) => C.FIELDS.map(f => f === 'lat' ? lat : f === 'lon' ? lon : tags[f] || '').join('\t');
function cityCsv() {
  const r = [];
  for (const [name, lat, lon] of [['Nordviertel', 50.01, 10], ['Südviertel', 49.99, 10], ['Ostviertel', 50, 10.015]]) {
    r.push(row(lat, lon, { place: 'suburb', name }));
    for (let i = 0; i < 6; i++) {
      const d = i * 0.0003;
      r.push(row(lat + d, lon, { amenity: 'restaurant', name: `${name} Essen ${i}` }), row(lat, lon + d, { amenity: 'bar', name: `${name} Bar ${i}` }),
        row(lat - d, lon, { leisure: 'park', name: `${name} Park ${i}` }), row(lat, lon - d, { tourism: 'museum', name: `${name} Museum ${i}` }));
    }
  }
  return '@lat\t@lon\t' + C.FIELDS.slice(2).join('\t') + '\n' + r.join('\n') + '\n';
}
const HIT = [{ lat: '50', lon: '10', boundingbox: ['49.95', '50.05', '9.95', '10.05'], display_name: 'Testhausen, Land', importance: 0.6 }];
const fakeNet = async u => {
  if (u.startsWith('https://nominatim.openstreetmap.org/')) return { ok: true, status: 200, json: async () => HIT };
  if (C.OVERPASS_SERVERS.includes(u)) return { ok: true, status: 200, text: async () => cityCsv() };
};

// bootApp lädt den Kern; die Zusatzmodule bringen eigene Bedienelemente mit (Reihenfolge wie in app.html)
function boot(opt) {
  const w = bootApp({ fetch: fakeNet, ...opt }); wins.push(w);
  for (const f of ['app-extra.js', 'gruppe.js', 'insights.js', 'app-more.js', 'app-reise.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8') + `\n//# sourceURL=${f}`);
  return w;
}
async function violations(w) {
  w.eval(axeSource);
  // color-contrast braucht Layout und Canvas, beides fehlt in jsdom
  const res = await w.axe.run(w.document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'], rules: { 'color-contrast': { enabled: false } } });
  return Array.from(res.violations, v => `${v.id} (${v.impact}): ${v.help}: ${Array.from(v.nodes, n => String(n.target)).slice(0, 3).join(', ')}`);
}

test('axe: Startzustand der App ohne Befunde', dom, async () => {
  const w = boot();
  assert.deepEqual(await violations(w), []);
  assert.deepEqual(w.errors, []);
});

test('axe: Gruppe mit offenem Regler-Feld und Ergebnisliste ohne Befunde', dom, async () => {
  const w = boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Mia', type: 'chill' }] } });
  const d = w.document;
  d.querySelector('.tunebtn').click();
  d.querySelector('.tinfo button').click();
  await search(w, 'Testhausen');
  await until(() => d.querySelector('#results article'));
  for (const c of [...d.querySelectorAll('#results input[data-k]')].slice(0, 2)) c.click();
  assert.ok(d.querySelector('#compare table'), 'Vergleich offen');
  assert.deepEqual(w.errors, []);
  assert.deepEqual(await violations(w), []);
});

// ---- Kontrast der Theme-Farben in app.css: Text auf Hintergrund mindestens 4,5:1 ----
const html = fs.readFileSync(path.join(web, 'app.css'), 'utf8'); // CSS liegt seit R6-234 in app.css
const vars = re => { const m = re.exec(html); assert.ok(m, `CSS-Block fehlt: ${re}`); return Object.fromEntries([...m[1].matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\b/g)].map(x => [x[1], x[2]])); };
const lum = hex => {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  return [0, 2, 4].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('Kontrast: --text, --muted, --dim und --accent auf allen Flächen in Hell und Dunkel', () => {
  const dark = vars(/\n:root \{ (--bg:[^}]*)\}/);
  const light = { ...dark, ...vars(/:root\[data-theme="light"\] \{ (color-scheme:light;[^}]*)\}/) };
  const low = [];
  for (const [theme, v] of [['dunkel', dark], ['hell', light]]) {
    for (const fg of ['text', 'muted', 'dim', 'accent']) for (const bg of ['bg', 'bg2', 'card']) {
      // Hell: --dim und --accent stehen als Text nur auf Weiß (bg, card), nicht auf der grauen Feldfläche
      if (theme === 'hell' && bg === 'bg2' && (fg === 'dim' || fg === 'accent')) continue;
      const r = ratio(v[fg], v[bg]);
      if (!(r >= 4.5)) low.push(`${theme}: --${fg} ${v[fg]} auf --${bg} ${v[bg]}: ${r.toFixed(2)}:1`);
    }
  }
  assert.deepEqual(low, []);
});
