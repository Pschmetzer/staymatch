'use strict';
// R6-376: Methodik-Seite DE/EN, aus Code und Daten erzeugt, von Stadt- und Startseiten verlinkt
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../shared/core.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');

test('R6-376: jede Sprache zeigt alle Reisetypen, Umkreis, Datenstand und das Sprachpaar', () => {
  for (const [f, self] of [['methodik.html', '/methodik'], ['en/methodology.html', '/en/methodology']]) {
    const h = read(f);
    assert.ok(h.includes(`<link rel="canonical" href="https://staymatch.pro${self}">`), f);
    for (const href of ['https://staymatch.pro/methodik', 'https://staymatch.pro/en/methodology']) assert.ok(h.includes(`href="${href}"`), `${f}: ${href}`);
    const weights = h.slice(h.indexOf('id="gewichte"'), h.indexOf('id="stand"'));
    assert.equal((weights.match(/<th scope="row">/g) || []).length, Object.keys(C.PRESETS).length, f);
    assert.ok(h.includes(`${C.RADIUS.area} m`), f);
    assert.equal((h.slice(h.indexOf('id="stand"')).match(/<time datetime=/g) || []).length, fs.readdirSync(path.join(__dirname, '..', 'web', 'data')).filter(n => n.endsWith('.json') && n !== 'index.json').length, f);
    assert.ok(read('sitemap.xml').includes(`<loc>https://staymatch.pro${self}</loc>`), f);
  }
  assert.ok(!/[äöü]/.test(read('en/methodology.html').replace(/<footer>[\s\S]*/, '').replace(/<table>[\s\S]*?<\/table>/g, '')), 'kein Deutsch im englischen Text');
});

test('R6-376: Stadtseiten und „Wie wir rechnen“ verlinken die Seite', () => {
  assert.match(read('index.html'), /href="\/methodik"/);
  assert.match(read('en.html'), /href="\/en\/methodology"/);
  assert.match(read('staedte/berlin.html'), /href="\/methodik"/);
  assert.match(read('en/cities/berlin.html'), /href="\/en\/methodology"/);
});

test('R6-376: jeder Reisetyp hat einen englischen Namen', async () => {
  const { PRESET_EN } = await import('../scripts/build-city-pages.mjs');
  assert.deepEqual(Object.keys(C.PRESETS).filter(k => !PRESET_EN[k]), []);
});
