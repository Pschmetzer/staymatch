// Klassische Skripte teilen sich den globalen Bereich: ein doppelt deklarierter Name (z. B. nach einem Merge)
// lässt das zweite Skript gar nicht laden. Läuft mit: node --test tests/globale-namen.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
// Alle Dateien hintereinander als ein Skript übersetzen (ohne Ausführen): doppeltes let/const/class ist dann ein SyntaxError
const compile = files => new vm.Script(files.map(read).join('\n;\n'));

const pages = ['web', 'web/en', 'extension'].flatMap(dir => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.html')).map(f => `${dir}/${f}`));

test('HTML-Seiten: kein globaler Name doppelt', () => {
  for (const page of pages) {
    const files = [...read(page).matchAll(/<script src="([^"?]+)[^"]*"/g)].map(m => m[1])
      .map(src => path.posix.join(src.startsWith('/') ? 'web' : path.posix.dirname(page), src));
    assert.doesNotThrow(() => compile(files), page);
  }
});

test('Content-Scripts: kein globaler Name doppelt', () => {
  for (const c of JSON.parse(read('extension/manifest.json')).content_scripts) assert.doesNotThrow(() => compile(c.js.map(f => `extension/${f}`)), c.js.join(' '));
});
