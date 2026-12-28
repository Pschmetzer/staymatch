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
  assert.match(js, /say\(\$\('status'\), \(solo\(\) \? t\('Top \{n\} von \{a\} Vierteln/);
  assert.match(js, /say\(el\.querySelector\('\[data-warn\]'\)/);
});

test('R6-225: Kontrastmodus macht Balken, Punkte und Plaketten sichtbar', () => {
  for (const f of ['app.html', 'en/app.html']) assert.match(web(f), /href="\/?app\.css"/); // CSS steht seit R6-234 in app.css
  {
    const css = /@media \(forced-colors: active\) \{[\s\S]*?\.result \.score[^}]*\} \}/.exec(web('app.css'))[0];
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

test('R6-227: Karte nennt auf Englisch zusätzlich Meilen, auf Deutsch nicht', () => {
  const card = lang => {
    const vm = require('node:vm'), ctx = { SM_LANG: lang, console, URL, URLSearchParams, Intl };
    ctx.window = ctx; vm.createContext(ctx);
    for (const f of ['core.js', 'i18n.js', 'i18n-en-scoring.js', 'scoring.js']) vm.runInContext(web(f), ctx, { filename: f });
    const SM = ctx.StayMatch;
    const areas = [{ name: 'A', lat: 52.5, lon: 13.4 }];
    const pois = [{ lat: 52.5037, lon: 13.4, cat: 'transit', tags: {} }];
    SM.scoreAreas(areas, pois, 800); SM.annotateCentre(areas, { lat: 52.52, lon: 13.4 });
    const ppl = [{ name: 'Du', type: 'sights', w: SM.PRESETS.sights.w }];
    areas[0].group = SM.groupScore(areas[0].norm, ppl, 0.6); areas[0].vetoes = [];
    return SM.cardHtml(areas[0], 0, { ranked: areas, byTotal: areas, pool: areas, ppl, relevant: [], awards: SM.awards(areas, ppl), stats: {}, medCentre: 3000, minDist: 1200, pois, r: 800 }, { url: '#', key: 'a', sortMode: 'fair' });
  };
  assert.match(card('en'), /Station 411 m \(0\.3 mi\)/);
  assert.match(card('en'), /2\.2 km \(1\.4 mi\) from the centre/);
  assert.doesNotMatch(card('de'), / mi\)/);
});

test('R6-228: gleichnamige Teilflächen eines Parks zählen bis 400 m als ein Ort, Cafés nicht', () => {
  const SM = require('../web/scoring.js') && globalThis.StayMatch;
  const at = (m, tags, name = 'Rosengarten', cat = 'chill') => ({ lat: 52.5, lon: 13.4 + m / (111320 * Math.cos(52.5 * Math.PI / 180)), cat, name, tags });
  const garden = { leisure: 'garden' }, cafe = { amenity: 'cafe' };
  assert.equal(SM.dedupePois([at(0, garden), at(150, garden), at(390, { leisure: 'park' })]).length, 1);
  assert.equal(SM.dedupePois([at(0, garden), at(450, garden)]).length, 2);
  assert.equal(SM.dedupePois([at(0, garden), at(150, garden, 'Stadtpark')]).length, 2);
  assert.equal(SM.dedupePois([at(0, cafe), at(150, cafe)]).length, 2);
  assert.equal(SM.dedupePois([at(0, garden), at(150, cafe)]).length, 2);
});

test('R6-229: Privat- und Schulgärten zählen nicht als Chillen', () => {
  require('../web/scoring.js'); const SM = globalThis.StayMatch;
  const cats = name => SM.categoriesOf({ leisure: 'garden', name });
  for (const n of ['Privatgarten', 'Schulgarten der Picasso Grundschule', 'Jardin privé', 'Vorgarten', 'Hausgarten']) assert.deepEqual(cats(n), [], n);
  for (const n of ['Rosengarten', 'Hausburgpark', 'Von-der-Schulenburg-Park', '']) assert.deepEqual(cats(n), ['chill'], n);
  assert.deepEqual(SM.categoriesOf({ leisure: 'garden', 'garden:type': 'residential' }), []);
  assert.deepEqual(SM.categoriesOf({ leisure: 'garden', tourism: 'attraction', name: 'Privatgarten' }), ['sights']);
});

test('R6-230: über 1 km nennt die Karte zusätzlich die Radzeit', () => {
  const js = web('app-extra.js');
  const bike = new Function('return ' + /const bike = (m => [^,]+), tb/.exec(js)[1])();
  assert.equal(bike(1000), 0); assert.equal(bike(3000), 16); assert.equal(bike(null), 0);
  assert.match(js, /const ride = cb \? ' · 🚲 ' \+ t\('Zentrum mit dem Rad ≈ \{m\} Min\.'/);
});

test('R6-231: Ergebniskarten ab der 9. werden erst bei Bedarf gerendert', () => {
  assert.match(web('app.css'), /#results > li:nth-child\(n\+9\) > \.result \{ content-visibility:auto; contain-intrinsic-size:auto 560px; \}/);
});

test('R6-232: Städtekacheln bieten eine 340-px-Variante an, die Dateien gibt es', () => {
  for (const f of ['app.html', 'en/app.html']) {
    const sets = [...web(f).matchAll(/srcset="([^"]+)" sizes="/g)].map(m => m[1]);
    assert.equal(sets.length, 10, f);
    for (const url of sets.flatMap(s => s.split(', ').map(x => x.split(' ')[0]))) {
      assert.ok(url.startsWith('/media/'), url); // relativ ginge auf /en/app ins Leere
      assert.ok(fs.existsSync(path.join(__dirname, '..', 'web', url)), url);
    }
  }
});
