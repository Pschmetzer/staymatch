const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// R6-422: Die Leaflet-Version in THIRD_PARTY.md muss zur eingecheckten Datei passen
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('THIRD_PARTY.md nennt die ausgelieferte Leaflet-Version', () => {
  const v = /Leaflet (\d+\.\d+\.\d+)/.exec(read('web/vendor/leaflet/leaflet.js'))[1];
  assert.ok(read('THIRD_PARTY.md').includes(`| Leaflet ${v} `));
});
