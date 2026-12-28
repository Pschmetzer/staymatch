// R7-268: deploy.sh bricht ab, wenn der Live-Stand nicht die kanonische Adresse nennt (Block gegen ein falsches curl)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const block = /^# R7-268:[\s\S]*?(?=^want=)/m.exec(read('scripts/deploy.sh'));

const live = { '/': read('web/index.html'), '/robots.txt': read('web/robots.txt'), '/sitemap.xml': read('web/sitemap.xml') };
const old = (s) => s.replaceAll('https://staymatch.pro', 'https://staymatch-tau.vercel.app');

// curl wird zur Shell-Funktion, die je nach Pfad eine Antwort aus der Umgebung ausgibt
const run = (pages) => spawnSync('sh', ['-c', `set -e
fail() { echo "$1" >&2; exit 1; }
curl() { case "$2" in */robots.txt) printf '%s' "$ROBOTS";; */sitemap.xml) printf '%s' "$SITEMAP";; *) printf '%s' "$HOME_PAGE";; esac; }
SITE=https://example.invalid
${block[0]}
echo ok`], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME_PAGE: pages['/'], ROBOTS: pages['/robots.txt'], SITEMAP: pages['/sitemap.xml'] } });

test('deploy.sh: Host-Prüfung', { skip: process.platform === 'win32' && 'braucht sh' }, () => {
  assert.ok(block, 'Block fehlt in scripts/deploy.sh');
  const ok = run(live);
  assert.equal(ok.status, 0, ok.stderr);
  for (const p of Object.keys(live)) {
    const r = run({ ...live, [p]: old(live[p]) });
    assert.equal(r.status, 1, `alter Stand in ${p} muss abbrechen`);
  }
  assert.equal(run({ ...live, '/sitemap.xml': '' }).status, 1, 'leere Sitemap muss abbrechen');
});
