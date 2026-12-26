// R5-150: README.md und README.de.md sollen dieselben Abschnitte, Befehle und Links haben.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const en = read('README.md'), de = read('README.de.md');
const all = (s, re) => [...s.matchAll(re)].map(m => m[1]);
// Befehlszeilen der bash-Blöcke ohne Kommentar; die Platzhalter sind übersetzt
const commands = s => all(s, /```bash\n([\s\S]*?)```/g).join('').split('\n')
  .map(l => l.replace(/\s+#.*$/, '').replace('[Stadt ...]', '[city ...]')).filter(Boolean);
// Verlinkte Dateien, ohne den Sprachumschalter
const files = s => [...new Set(all(s, /\]\((?!https?:|#)([^)]+)\)/g))].filter(f => !/^README(\.de)?\.md$/.test(f)).sort();

test('gleich viele Abschnitte in derselben Reihenfolge', () => {
  assert.strictEqual(all(en, /^(##+) /gm).join(), all(de, /^(##+) /gm).join());
});
test('gleiche Befehle', () => assert.deepStrictEqual(commands(de), commands(en)));
test('gleiche verlinkte Dateien, und alle gibt es', () => {
  assert.deepStrictEqual(files(de), files(en));
  for (const f of files(en)) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
});
test('kein Link im Alt-Text eines Bildes (sonst zeigt GitHub den Rohtext)', () => {
  for (const s of [en, de]) assert.doesNotMatch(s, /!\[[^\]\n]*\[[^\]\n]*\]\(/);
});
