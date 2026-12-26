// [dc-task:3150279964] Version und Datum im Footer, nur im Build eingesetzt.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
let hasEsbuild = true;
try { require.resolve('esbuild'); } catch { hasEsbuild = false; }

const build = env => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-footer-'));
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-web.mjs')], { env: { ...process.env, ...env, OUT: out }, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  const page = f => fs.readFileSync(path.join(out, f), 'utf8');
  const pages = { de: page('index.html'), en: page('en.html') };
  fs.rmSync(out, { recursive: true, force: true });
  return pages;
};

test('Build: Footer nennt Version und letztes Update', { skip: !hasEsbuild && 'esbuild fehlt' }, () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(root, 'extension', 'manifest.json'), 'utf8'));
  const { de, en } = build({ GITHUB_STARS: '0' });
  const footer = html => html.slice(html.indexOf('<footer>'), html.indexOf('</footer>'));
  assert.match(footer(de), new RegExp(`Version ${version.replace(/\./g, '\\.')}, letztes Update <time datetime="\\d{4}-\\d\\d-\\d\\d">\\d\\d\\.\\d\\d\\.\\d{4}</time>`));
  assert.match(footer(en), new RegExp(`Version ${version.replace(/\./g, '\\.')}, last update <time datetime="\\d{4}-\\d\\d-\\d\\d">\\d{1,2} [A-Za-z]+ \\d{4}</time>`));
});

// [dc-task:3323314134] Sterne-Zähler, fest im Build
test('Build: GitHub-Sterne stehen fest in der Seite, 0 lässt sie weg', { skip: !hasEsbuild && 'esbuild fehlt' }, () => {
  const some = build({ GITHUB_STARS: '1234' });
  assert.match(some.de, /1\.234 Sterne auf GitHub/);
  assert.match(some.en, /1,234 stars on GitHub/);
  assert.match(build({ GITHUB_STARS: '1' }).de, /1 Stern auf GitHub/);
  assert.doesNotMatch(build({ GITHUB_STARS: '0' }).de, /Sterne? auf GitHub<\/span>/);
});
