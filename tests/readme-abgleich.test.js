// R5-150: README.md und README.de.md haben dieselben Abschnitte in derselben Reihenfolge (Gliederung, Listen, Codeblöcke).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const form = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').split(/^## /m).map(part => ({
  absaetze: part.split(/\n{2,}/).length,
  listen: (part.match(/^(- |\d+\. )/gm) || []).length,
  code: (part.match(/^\s*```/gm) || []).length / 2
}));

test('README.md und README.de.md sind gleich gegliedert', () => {
  assert.deepStrictEqual(form('README.de.md'), form('README.md'));
});
