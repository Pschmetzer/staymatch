// R6-486: Eine Stadt steht überall oder nirgends: scripts/cities.json (mit Daten), Stadtseiten, Datalist DE/EN, Aliase in data/index.json.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const index = JSON.parse(read('web/data/index.json'));
const list = JSON.parse(read('scripts/cities.json'));
const has = f => fs.existsSync(path.join(root, f));
const cities = Object.keys(list).filter(k => has(`web/data/${k}.json`)).sort(); // ohne Datei: nur vorgemerkt
const resolve = name => SM.cityKeys(name).map(k => (Object.hasOwn(index, k) ? index[k] : null)).find(Boolean); // wie cityFile in app.js

test('Stadtseiten und cities.json nennen dieselben Städte', () => {
  const pages = fs.readdirSync(path.join(root, 'web', 'staedte')).map(f => f.replace(/\.html$/, '')).sort();
  assert.deepEqual(pages, cities);
  assert.equal(fs.readdirSync(path.join(root, 'web', 'en', 'cities')).length, cities.length, 'englische Stadtseiten');
});

for (const page of ['web/index.html', 'web/en.html']) {
  test(`${page}: Datalist enthält jede Stadt genau einmal`, () => {
    const values = [...new RegExp('<datalist id="cities">(.*?)</datalist>', 's').exec(read(page))[1].matchAll(/value="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(values.map(resolve).sort(), cities.map(c => `${c}.json`));
  });
}

test('jeder Alias (auch Lisbon, Prague, Rome, Vienna) löst in data/index.json auf seine Stadt auf', () => {
  for (const key of cities) {
    const aliases = Array.isArray(list[key]) ? list[key] : list[key].aliases;
    for (const a of aliases) assert.equal(index[a], `${key}.json`, a);
  }
  for (const [name, key] of [['Lisbon', 'lissabon'], ['Prague', 'prag'], ['Rome', 'rom'], ['Vienna', 'wien']]) assert.equal(resolve(name), `${key}.json`, name);
});
