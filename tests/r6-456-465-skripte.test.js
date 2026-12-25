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

const run = (script, cwd, args = []) => spawnSync(process.execPath, [path.join(root, '.github', 'scripts', script), ...args], { cwd, encoding: 'utf8' });
const page = (head = '', body = '<h1>x</h1>') => `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>t</title><meta name="viewport" content="width=device-width">${head}</head><body>${body}</body></html>`;
const SEO = '<link rel="canonical" href="https://staymatch.pro/"><meta name="description" content="d">';

test('check-html: indexierbare Seite braucht canonical, description, genau ein h1 und Bildmaße', (t) => {
  const dir = tmpDir(t, {
    'gut.html': page(SEO, '<h1>x</h1><!-- <h1> --><img src="data:," alt="" width="1" height="1">'),
    'noindex.html': page('<meta name="robots" content="noindex">', ''),
    'schlecht.html': page('', '<h1>a</h1><h1>b</h1><img src="data:," alt="">'),
  });
  const ok = run('check-html.mjs', dir, ['gut.html', 'noindex.html']);
  assert.equal(ok.status, 0, ok.stderr);
  const bad = run('check-html.mjs', dir, ['schlecht.html']);
  assert.equal(bad.status, 1);
  for (const re of [/canonical/, /description/, /2 <h1>/, /width\/height/]) assert.match(bad.stderr, re);
});
