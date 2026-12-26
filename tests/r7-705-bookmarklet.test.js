// R7-705: Lesezeichen aus parse.js und rank.js (scripts/build-bookmarklet.mjs), ausgeführt auf einer selbst gebauten Suchseite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const D = require('./helpers/dom.js');
let esbuild = null;
try { esbuild = require('esbuild'); } catch {}
const skip = (!D.JSDOM || !esbuild) && 'jsdom oder esbuild nicht installiert';
test.after(D.closeAll);

function build() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-bm-'));
  execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-bookmarklet.mjs')], { env: { ...process.env, OUT: out }, stdio: 'pipe' });
  const url = fs.readFileSync(path.join(out, 'staymatch-bookmarklet.txt'), 'utf8').trim();
  fs.rmSync(out, { recursive: true, force: true });
  return url;
}

test('Lesezeichen: beste fünf auf der Suchseite, zweiter Klick schließt, nichts wird gespeichert', { skip }, () => {
  const url = build();
  assert.match(url, /^javascript:/);
  assert.ok(url.length < 200_000, `${url.length} Zeichen`);
  const code = decodeURIComponent(url.slice('javascript:'.length));
  const { w, doc } = D.makePage({ body: D.searchBody(), scripts: [] });
  let root = null;
  const attach = w.Element.prototype.attachShadow;
  w.Element.prototype.attachShadow = function (o) { return (root = attach.call(this, o)); };
  w.eval(code);
  assert.equal(root.querySelectorAll('a[href*="/rooms/"]').length, 4);
  assert.match(root.textContent, /4 Unterkünfte auf dieser Seite bewertet/);
  assert.equal(root.querySelector('[aria-label="Schließen"]').tagName, 'BUTTON');
  assert.equal(w.localStorage.length, 0);
  assert.equal(w.StayMatchRank, undefined, 'nichts landet global in der Seite');
  w.eval(code);
  assert.equal(doc.getElementById('sm-bookmarklet'), null);
});
