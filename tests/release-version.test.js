const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, '.github/scripts/check-version.mjs');
const FILES = ['extension/manifest.json', 'package.json', 'web/index.html', 'web/en.html'];
const version = require('../extension/manifest.json').version;
const run = (cwd, ...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });

test('Version ist im Repo überall gleich, auch mit passendem Tag', () => {
  assert.strictEqual(run(ROOT).status, 0, run(ROOT).stderr);
  assert.strictEqual(run(ROOT, `v${version}`).status, 0);
});

test('falscher Tag fällt auf', () => {
  assert.strictEqual(run(ROOT, 'v0.0.0').status, 1);
  assert.strictEqual(run(ROOT, version).status, 1);
});

test('veraltete softwareVersion oder alter Download-Name fällt auf', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-version-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [file, from, to] of [
    ['web/index.html', `"softwareVersion":"${version}"`, '"softwareVersion":"0.0.1"'],
    ['web/en.html', `download="staymatch-${version}.zip"`, 'download="staymatch-0.0.1.zip"'],
  ]) {
    for (const f of FILES) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    }
    const p = path.join(dir, file);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(from, to));
    const r = run(dir);
    assert.strictEqual(r.status, 1);
    assert.match(r.stderr, new RegExp(file.replace('.', '\\.')));
  }
});
