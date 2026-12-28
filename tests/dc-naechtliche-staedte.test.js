// Nächtlicher Abruf (IDEEN 436, 437): Auswahl der Städte und Nachziehen der Texte
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const norm = require('../shared/core.js').normCity;

test('Wunschliste: zusammen mit den vorhandenen 55 Städte, Schreibweisen passen zur Suche', () => {
  const targets = JSON.parse(read('scripts/target-cities.json')), list = JSON.parse(read('scripts/cities.json'));
  assert.equal(new Set([...Object.keys(list), ...Object.keys(targets)]).size, 55);
  // Städte aus Runde 8 (C1): vorhanden oder vorgemerkt
  for (const k of 'brussel antwerpen zurich salzburg warschau bratislava ljubljana zagreb tallinn riga helsinki palma malaga nizza bologna dubrovnik split marrakesch'.split(' ')) assert.ok(k in list || k in targets, k);
  for (const [k, aliases] of Object.entries(targets)) { assert.match(k, /^[a-z]+$/); for (const a of aliases) assert.equal(norm(a), a); }
});

test('Auswahl: erst fehlende, dann alte; höchstens drei; eine scheiternde Stadt blockiert nicht', async () => {
  const { pickCities } = await import('../scripts/nightly-cities.mjs');
  const now = 1000 * 864e5, old = now - 61 * 864e5, fresh = now - 864e5;
  const have = [{ key: 'a', t: fresh }, { key: 'b', t: old }];
  assert.deepEqual(pickCities(have, ['a', 'c'], now), ['c', 'b']);
  assert.deepEqual(pickCities([{ key: 'a', t: fresh }], [], now), []);
  const many = ['c', 'd', 'e', 'f', 'g'];
  const seen = new Set([0, 1].flatMap(d => pickCities(have, many, now, 3, d)));
  assert.equal(pickCities(have, many, now, 3, 0).length, 3);
  for (const k of many) assert.ok(seen.has(k), k);
});

test('Texte: eine neue Stadt steht in Datenschutz, PRIVACY, README und 404-Seite; zweimal ändert nichts', async () => {
  const { cityTexts } = await import('../scripts/sync-city-texts.mjs');
  const names = ['web/datenschutz.html', 'web/en/privacy.html', 'PRIVACY.md', 'README.md', 'README.de.md', 'web/page404.js'];
  const files = Object.fromEntries(names.map(f => [f, read(f)]));
  const cities = [{ key: 'munchen', name: 'München' }, { key: 'wien', name: 'Wien' }];
  const out = cityTexts(files, cities);
  assert.match(out['web/datenschutz.html'], /Für 2 Städte \(München, Wien\)/);
  assert.match(out['web/en/privacy.html'], /2 cities are preloaded/);
  assert.match(out['PRIVACY.md'], /derzeit 2\)/);
  assert.match(out['web/page404.js'], /munchen: 'München'/);
  assert.match(out['web/page404.js'], /munchen: \['munich', 'Munich'\]/);
  assert.deepEqual(cityTexts(out, cities), out);
});
