const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// R6-418: Städteliste und -zahl im Datenschutztext müssen zu den vorab geladenen Städten passen (scripts/cities.json mit Datei in web/data/)
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const files = Object.keys(JSON.parse(read('scripts/cities.json'))).filter((k) => fs.existsSync(path.join(root, 'web', 'data', k + '.json'))).map((k) => k + '.json').sort();
const index = JSON.parse(read('web/data/index.json'));
const key = (name) => name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

test('datenschutz.html: Zahl und Namen der vorab geladenen Städte', () => {
  const m = /Für (\d+) Städte \(([^)]+)\) sind die Orte vorab geladen/.exec(read('web/datenschutz.html'));
  assert.ok(m, 'Satz mit der Städteliste fehlt');
  const names = m[2].split(',').map((s) => s.trim());
  assert.equal(Number(m[1]), files.length);
  assert.deepEqual(names.map((n) => index[n.toLowerCase()] || index[key(n)] || n).sort(), files);
});

test('PRIVACY.md: Zahl der vorab geladenen Städte', () => {
  const m = /`scripts\/prefetch-cities\.mjs`, derzeit (\d+)\)/.exec(read('PRIVACY.md'));
  assert.ok(m, 'Angabe „derzeit …“ fehlt');
  assert.equal(Number(m[1]), files.length);
});
