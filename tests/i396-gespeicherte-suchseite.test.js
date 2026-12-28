// IDEEN Nr. 396: scripts/e2e-saved-search.mjs gegen eine selbst gebaute Seite. Ohne Playwright übersprungen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const root = path.join(__dirname, '..');
let skip = false;
try { require.resolve('playwright'); } catch { skip = 'Playwright nicht installiert (nur lokal, NODE_PATH="$(npm root -g)")'; }
const run = arg => spawnSync(process.execPath, ['scripts/e2e-saved-search.mjs', arg], { cwd: root, encoding: 'utf8', timeout: 120000 });

test('gespeicherte Suchseite: Preis, Sterne, Betten und Panel werden erkannt', { skip }, () => {
  const r = run(path.join('tests', 'fixtures', 'airbnb', 'de-de-2026-12-25.html'));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /✗/);
});

test('Seite ohne Unterkünfte schlägt fehl; fehlende Datei ist ein Aufruffehler', { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-e2e-'));
  fs.writeFileSync(path.join(dir, 'leer.html'), '<!doctype html><title>x</title><p>nichts</p>');
  assert.equal(run(dir).status, 1);
  assert.equal(run(path.join(dir, 'gibtsnicht.html')).status, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});
