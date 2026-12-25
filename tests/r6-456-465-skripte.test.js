// R6-456 bis R6-465: Deploy- und Prüfskripte, jeweils gegen einen kleinen Wegwerf-Ordner
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');

function tmpDir(t, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-skript-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

test('deploy.sh bricht bei einem Commit ab, der nicht auf origin/main liegt', { skip: process.platform === 'win32' }, (t) => {
  const dir = tmpDir(t, { 'repo/scripts/deploy.sh': fs.readFileSync(path.join(root, 'scripts', 'deploy.sh'), 'utf8') });
  const repo = path.join(dir, 'repo');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, stdio: 'pipe' });
  execFileSync('git', ['init', '-q', '--bare', path.join(dir, 'origin.git')]);
  git('init', '-q');
  git('checkout', '-q', '-b', 'main');
  git('add', '.');
  git('commit', '-qm', 'eins');
  git('remote', 'add', 'origin', path.join(dir, 'origin.git'));
  git('push', '-q', 'origin', 'main');
  git('commit', '-qm', 'nur lokal', '--allow-empty');
  const r = spawnSync('sh', ['scripts/deploy.sh'], { cwd: repo, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /nicht auf origin\/main/);
});
