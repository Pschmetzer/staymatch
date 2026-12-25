// R6-467: `check-domains.mjs --store` prüft, was vor der Einreichung nur als Checkliste stand.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const script = path.join(root, '.github', 'scripts', 'check-domains.mjs');
const has = cmd => { try { execFileSync(cmd, ['-v'], { stdio: 'ignore' }); return true; } catch { return false; } };
const skip = !(has('zip') && has('unzip')) && 'zip/unzip fehlt';
const run = (...args) => spawnSync('node', [script, ...args], { cwd: root, encoding: 'utf8' });
const tmpDir = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-store-t-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const edit = (file, fn) => { const j = JSON.parse(fs.readFileSync(file, 'utf8')); fn(j); fs.writeFileSync(file, JSON.stringify(j)); };

test('ohne --store bleibt localhost ein Hinweis, mit --store ist es ein Fehler', () => {
  const dev = run();
  assert.equal(dev.status, 0, dev.stderr);
  assert.match(dev.stderr, /Hinweis: localhost/);
  const store = run('--store');
  assert.equal(store.status, 1);
  assert.match(store.stderr, /localhost.*manifest\.json/);
});

test('--store: das gebaute ZIP ist bereit', { skip }, t => {
  const zip = path.join(tmpDir(t), 'p.zip');
  execFileSync('sh', [path.join(root, 'scripts', 'build-plugin-zip.sh'), zip], { stdio: 'ignore' });
  const r = run('--store', zip);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /bereit für den Store/);
});

test('--store: zu langer Name, zu lange Beschreibung und falsche Icons werden gemeldet', t => {
  const dir = tmpDir(t);
  fs.cpSync(path.join(root, 'extension'), dir, { recursive: true });
  edit(path.join(dir, '_locales', 'en', 'messages.json'), m => { m.extName.message = 'x'.repeat(76); m.extDesc.message = 'x'.repeat(133); });
  fs.copyFileSync(path.join(dir, 'icons', '16.png'), path.join(dir, 'icons', '48.png'));
  edit(path.join(dir, 'manifest.json'), m => { delete m.icons['128']; });
  const r = run('--store', dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /name \(en\): 76 Zeichen/);
  assert.match(r.stderr, /description \(en\): 133 Zeichen/);
  assert.match(r.stderr, /48\.png ist kein PNG mit 48×48/);
  assert.match(r.stderr, /Icon 128×128 fehlt/);
  assert.doesNotMatch(r.stderr, /\(de\)/);
});

test('--store: STORE.md nennt genau die festen Datenschutz-URLs (R6-479)', t => {
  const dir = tmpDir(t);
  fs.cpSync(path.join(root, 'extension'), path.join(dir, 'extension'), { recursive: true });
  const doc = fs.readFileSync(path.join(root, 'STORE.md'), 'utf8');
  const check = text => {
    fs.writeFileSync(path.join(dir, 'STORE.md'), text);
    return spawnSync('node', [script, '--store', 'extension'], { cwd: dir, encoding: 'utf8' }).stderr;
  };
  assert.doesNotMatch(check(doc), /STORE\.md/);
  assert.match(check(doc.replace('https://staymatch.pro/datenschutz\n', 'https://staymatch.pro/datenschutz (falls live)\n')), /STORE\.md: „Datenschutz-URL“/);
  assert.match(check(doc.replace(/^\*\*Privacy policy URL:.*\n/m, '')), /„Privacy policy URL“.*fehlt/);
});
