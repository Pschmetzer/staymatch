// Startseiten-Punkte aus IDEEN.md (452–462), für index.html und en.html.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const pages = ['index.html', 'en.html'];

for (const file of pages) {
  test(`${file}: Hero verlinkt die Demo-Aufnahme`, () => {
    const hero = read(file).split('<div class="stage"')[0];
    assert.match(hero, /href="#demo"/);
    assert.match(read(file), /<figure class="demo" id="demo">\s*<video /);
  });
}
