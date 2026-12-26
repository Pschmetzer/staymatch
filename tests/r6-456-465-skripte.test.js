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

test('deploy.sh: alter Host in Live-HTML, robots.txt oder Sitemap bricht den Smoke-Test ab (R7-268)', { skip: process.platform === 'win32' }, () => {
  const block = /^# Host im Live-Inhalt[\s\S]*?\n\n/m.exec(fs.readFileSync(path.join(root, 'scripts', 'deploy.sh'), 'utf8'));
  assert.ok(block, 'Host-Prüfung fehlt in scripts/deploy.sh');
  const web = (f) => fs.readFileSync(path.join(root, 'web', f), 'utf8');
  const live = { '/': web('index.html'), '/robots.txt': web('robots.txt'), '/sitemap.xml': web('sitemap.xml') };
  const smoke = (pages) => spawnSync('sh', ['-c', `SITE=https://x.invalid
fail() { echo "$1" >&2; exit 1; }
curl() { case "$2" in "$SITE/") printf %s "$HOME_PAGE";; */robots.txt) printf %s "$ROBOTS";; */sitemap.xml) printf %s "$SITEMAP";; esac; }
${block[0]}`], { encoding: 'utf8', env: { ...process.env, HOME_PAGE: pages['/'], ROBOTS: pages['/robots.txt'], SITEMAP: pages['/sitemap.xml'] } });
  const ok = smoke(live);
  assert.equal(ok.status, 0, ok.stderr);
  for (const p of Object.keys(live)) {
    const stale = smoke({ ...live, [p]: live[p].replaceAll('staymatch.pro', 'staymatch-tau.vercel.app') });
    assert.equal(stale.status, 1, `veralteter Stand unter ${p} fiel nicht auf`);
  }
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

test('check-links: prüft href/src in web/*.html und Markdown unter web/', (t) => {
  const dir = tmpDir(t, {
    'web/index.html': '<a href="/app#karte">a</a><a href="/plugin">p</a><a href="staymatch-plugin.zip">z</a><script src="/app.js"></script>',
    'web/app.html': '<h2 id="karte">k</h2><a href="index.html">s</a>',
    'web/app.js': '',
    'web/vercel.json': '{"redirects":[{"source":"/plugin","destination":"/"}]}',
  });
  const ok = run('check-links.mjs', dir);
  assert.equal(ok.status, 0, ok.stderr);
  fs.writeFileSync(path.join(dir, 'web', 'kaputt.html'), '<a href="/weg">a</a><a href="/app#weg">b</a><img src="weg.png">');
  fs.writeFileSync(path.join(dir, 'web', 'NOTICE.md'), '[x](weg.txt)');
  const bad = run('check-links.mjs', dir);
  assert.equal(bad.status, 1);
  for (const re of [/Ziel fehlt: \/weg/, /Anker nicht gefunden: \/app#weg/, /Ziel fehlt: weg\.png/, /NOTICE\.md: Datei nicht gefunden: weg\.txt/]) assert.match(bad.stderr, re);
});

test('check-size: Grenzen für og.png und web/media zusammen', (t) => {
  const dir = tmpDir(t, { 'web/og.png': Buffer.alloc(200_001), 'web/staedte/a.html': '', 'web/en/cities/a.html': '' });
  for (const f of ['index.html', 'en.html', 'app.html', 'en/app.html', '404.html', 'datenschutz.html', 'impressum.html']) fs.writeFileSync(path.join(dir, 'web', f), '');
  fs.mkdirSync(path.join(dir, 'web', 'media', 'staedte'), { recursive: true });
  for (let i = 0; i < 15; i++) fs.writeFileSync(path.join(dir, 'web', 'media', 'staedte', `${i}.webp`), Buffer.alloc(390_000));
  const r = run('check-size.mjs', dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /web\/og\.png: 200001 > 200000/);
  assert.match(r.stderr, /web\/media zusammen: 5850000 > 5500000/);
});
