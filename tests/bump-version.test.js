// R6-453: scripts/bump-version.mjs setzt alle Versionsstellen (auf einer Kopie der echten Dateien)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const FILES = ['package.json', 'extension/manifest.json', 'web/version.json', 'web/index.html', 'web/en.html', 'CHANGELOG.md', 'web/feed.xml'];

function copy(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-bump-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of FILES) fs.cpSync(path.join(ROOT, f), path.join(dir, f));
  return dir;
}
const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');

test('Neue Version steht an allen Stellen, der Feed passt zum CHANGELOG', async (t) => {
  const { bump } = await import('../scripts/bump-version.mjs');
  const dir = copy(t);
  bump(dir, '9.8.7', '2027-01-02');
  for (const f of ['package.json', 'extension/manifest.json', 'web/version.json']) assert.equal(JSON.parse(read(dir, f)).version, '9.8.7');
  assert.equal(JSON.parse(read(dir, 'extension/manifest.json')).manifest_version, 3);
  for (const f of ['web/index.html', 'web/en.html']) {
    assert.match(read(dir, f), /"softwareVersion":"9\.8\.7"/);
    assert.deepEqual([...new Set(read(dir, f).match(/download="staymatch-[^"]*"/g))], ['download="staymatch-9.8.7.zip"']);
  }
  assert.match(read(dir, 'CHANGELOG.md'), /^## \[9\.8\.7\] - 2027-01-02$/m);
  assert.match(read(dir, 'web/feed.xml'), /StayMatch 9\.8\.7/);
});

test('CHANGELOG ohne „Unveröffentlicht“ bekommt einen neuen Kopf; doppelte Version wird abgelehnt', async () => {
  const { bumpChangelog } = await import('../scripts/bump-version.mjs');
  const out = bumpChangelog('# Änderungen\n\n## [1.0.0] - 2026-01-01\n', '1.0.1', '2027-01-02');
  assert.equal(out, '# Änderungen\n\n## [1.0.1] - 2027-01-02\n\n## [1.0.0] - 2026-01-01\n');
  assert.throws(() => bumpChangelog(out, '1.0.1', '2027-01-02'), /schon einen Abschnitt/);
});

test('Ungültige Version ändert nichts', async (t) => {
  const { bump } = await import('../scripts/bump-version.mjs');
  const dir = copy(t);
  assert.throws(() => bump(dir, 'v1.2', '2027-01-02'), /Aufruf/);
  assert.equal(read(dir, 'package.json'), read(ROOT, 'package.json'));
});
