// /app läuft mit Trusted Types (web/tt.js): Markup mit style-Attribut erscheint als Text, das Element fehlt dann.
// jsdom wendet die Policy nicht an, deshalb hier direkt prüfen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');
const { html } = require('../web/tt.js');
const read = f => fs.readFileSync(path.join(web, f), 'utf8');
const FILES = fs.readdirSync(web).filter(f => /^(app.*|gruppe|insights|scoring)\.js$/.test(f));

test('App-Vorlagen: kein style-Attribut, tt.js lässt es nicht durch', () => {
  for (const f of FILES) assert.doesNotMatch(read(f), /<\w+[^<>`]*\sstyle=/, f);
});

test('Hotels-Schalter übersteht die Trusted-Types-Policy', () => {
  const tpl = read('app-more.js').match(/hotelBox\.innerHTML = `([\s\S]*?)`;/)[1].replace(/\$\{[^}]*\}/g, 'x');
  assert.equal(html(tpl), tpl);
});
