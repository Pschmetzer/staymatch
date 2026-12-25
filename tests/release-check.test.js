// R6-507: die CHANGELOG-Prüfung des Release-Workflows (scripts/release-check.mjs) mit Beispiel-CHANGELOG
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const load = () => import('../scripts/release-check.mjs');
const LOG = `# Änderungen

## [1.2.0] - 2026-02-03

### Neu
- Zwei
- Drei

## [1.1.0]
- ohne Datum

## [1.0.1] - 2026-01-02

### Behoben

## [1.0.0] - 2026-01-01
- Eins

[1.0.0]: https://example.org/v1.0.0
`;

test('Abschnitt mit Datum liefert den Text bis zur nächsten Version', async () => {
  const { releaseNotes } = await load();
  assert.equal(releaseNotes(LOG, '1.2.0'), '### Neu\n- Zwei\n- Drei\n');
  assert.equal(releaseNotes(LOG.replace(/\n/g, '\r\n'), '1.2.0'), '### Neu\n- Zwei\n- Drei\n');
  assert.match(releaseNotes(LOG, '1.0.0'), /^- Eins\n/);
});

test('ohne Abschnitt, ohne Datum oder leer: Fehler', async () => {
  const { releaseNotes } = await load();
  assert.throws(() => releaseNotes(LOG, '9.9.9'), /keinen Abschnitt für 9\.9\.9/);
  assert.throws(() => releaseNotes(LOG, '1.2'), /keinen Abschnitt/);
  assert.throws(() => releaseNotes(LOG, '1.1.0'), /kein Datum/);
  assert.throws(() => releaseNotes(LOG, '1.0.1'), /ist leer/);
  assert.throws(() => releaseNotes('## [2.0.0] - 2026-01-01\n\n[2.0.0]: https://example.org\n', '2.0.0'), /ist leer/);
});

test('Kommandozeile: Tag mit „v“ schreibt release-notes.md, sonst Exit 1', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-rel-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), LOG);
  const run = (...a) => spawnSync(process.execPath, [path.join(root, 'scripts', 'release-check.mjs'), ...a], { cwd: dir, encoding: 'utf8' });
  assert.equal(run('v1.2.0').status, 0);
  assert.equal(fs.readFileSync(path.join(dir, 'release-notes.md'), 'utf8'), '### Neu\n- Zwei\n- Drei\n');
  const bad = run('v1.1.0');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /kein Datum/);
  assert.equal(run().status, 1);
});

test('release.yml ruft das Skript auf, die aktuelle Version im CHANGELOG besteht', async () => {
  const yml = fs.readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
  assert.match(yml, /run: node scripts\/release-check\.mjs "\$TAG"/);
  const { releaseNotes } = await load();
  const { version } = require('../extension/manifest.json');
  assert.ok(releaseNotes(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), version).trim());
});
