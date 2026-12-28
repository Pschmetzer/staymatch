// R6-402: Jeder Städte-Vorschlag der Startseiten (DE und EN) muss im Viertel-Finder und bei den Stadtseiten ankommen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const web = path.join(__dirname, '..', 'web');
const read = (f) => fs.readFileSync(path.join(web, f), 'utf8');
const index = JSON.parse(read('data/index.json'));

for (const [page, dir] of [['index.html', 'staedte'], ['en.html', 'en/cities']]) {
  test(`${page}: jeder Datalist-Wert führt zu Vorab-Daten (?c=) und Stadtseite`, () => {
    const values = [.../<datalist id="cities">(.*?)<\/datalist>/.exec(read(page))[1].matchAll(/value="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(values.length >= 10);
    for (const v of values) {
      // wie cityFile in app.js
      const file = SM.cityKeys(v).map((k) => (Object.hasOwn(index, k) ? index[k] : null)).find(Boolean);
      assert.ok(file && fs.existsSync(path.join(web, 'data', file)), `${v}: keine Vorab-Daten`);
      // Stadtseite in der Seitensprache: die Kachel mit diesem Namen verlinkt eine vorhandene Datei
      const tile = [...read(page).matchAll(/<a class="city" href="\/([^"]+)">(?:<img[^>]*>)?<span[^>]*>([^<]+)<\/span>/g)].find((m) => m[2] === v);
      assert.ok(tile && tile[1].startsWith(dir + '/') && fs.existsSync(path.join(web, tile[1] + '.html')), `${v}: keine Stadtseite`);
    }
  });
}
