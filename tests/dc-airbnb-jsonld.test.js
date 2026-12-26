// IDEEN 622: check-airbnb-live prüft das JSON-LD der Unterkunftsseite (nur mit Testdateien, ohne Netz).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { hasDom } = require('./helpers/app-dom');

const run = ld => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ld-')), 'room.html');
  fs.writeFileSync(f, ld ? `<script type="application/ld+json">${JSON.stringify(ld)}</script>` : '<p>leer</p>');
  return spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'check-airbnb-live.mjs'), f, '--room'], { encoding: 'utf8' });
};

test('Unterkunftsseite mit aggregateRating und geo (auch in @graph, Note mit Komma)', { skip: !hasDom && 'jsdom fehlt' }, () => {
  const r = run({ '@graph': [{ aggregateRating: { ratingValue: '4,9', reviewCount: 12 }, geo: { latitude: 41.4, longitude: 2.1 } }] });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /✗/);
});

test('fehlt geo oder das ganze JSON-LD, endet die Prüfung mit 1', { skip: !hasDom && 'jsdom fehlt' }, () => {
  const half = run({ aggregateRating: { ratingValue: 4.9, ratingCount: 3 } });
  assert.equal(half.status, 1);
  assert.match(half.stdout, /✓ aggregateRating\.ratingValue[\s\S]*✗ geo/);
  assert.equal(run(null).status, 1);
});
