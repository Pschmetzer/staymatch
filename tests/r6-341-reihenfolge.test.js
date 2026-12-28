// R6-341: CONTRIBUTING.md nennt die Content-Scripts vollständig und in der Reihenfolge des Manifests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('R6-341: Reihenfolge der Content-Scripts in CONTRIBUTING.md wie im Manifest', () => {
  const line = read('CONTRIBUTING.md').match(/Content-Scripts in der Reihenfolge des Manifests: ([^;]+);/)[1];
  assert.deepEqual([...line.matchAll(/`([^`]+)`/g)].map(m => m[1]), JSON.parse(read('extension/manifest.json')).content_scripts[0].js);
});
