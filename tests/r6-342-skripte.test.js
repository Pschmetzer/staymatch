// R6-342: jedes Skript steht in der Skript-Übersicht von CONTRIBUTING.md.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('R6-342: CONTRIBUTING.md nennt alle Dateien aus scripts/ und .github/scripts/', () => {
  const doc = fs.readFileSync(path.join(root, 'CONTRIBUTING.md'), 'utf8');
  const table = doc.slice(doc.indexOf('## Skripte'));
  for (const dir of ['scripts', '.github/scripts'])
    for (const f of fs.readdirSync(path.join(root, dir))) assert.ok(table.includes(f), `${dir}/${f}`);
});
