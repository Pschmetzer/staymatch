// R7-706: Userscript-Ausgabe (scripts/build-userscript.mjs), ausgeführt auf einer selbst gebauten Suchseite mit nachgestellten GM_*-Funktionen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-us-'));
execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-userscript.mjs')], { env: { ...process.env, OUT: out }, stdio: 'pipe' });
const script = fs.readFileSync(path.join(out, 'staymatch.user.js'), 'utf8');
fs.rmSync(out, { recursive: true, force: true });

function run() {
  const { w, doc } = D.makePage({ body: D.searchBody(), scripts: [] });
  delete w.chrome;
  const gm = new Map();
  Object.assign(w, { GM_getValue: k => gm.get(k), GM_setValue: (k, v) => gm.set(k, v), GM_listValues: () => [...gm.keys()], GM_deleteValue: k => gm.delete(k) });
  w.eval(script);
  return { w, doc, gm };
}

test('Kopf: Seiten aus dem Manifest, ohne localhost, mit Speicher-Rechten', () => {
  assert.match(script, /^\/\/ ==UserScript==\n/);
  assert.match(script, /\/\/ @match\s+https:\/\/www\.airbnb\.de\/\*/);
  assert.match(script, /\/\/ @match\s+https:\/\/staymatch\.pro\/\*/);
  assert.match(script, /\/\/ @exclude\s+https:\/\/\*\/book\/\*/);
  assert.match(script, /\/\/ @grant\s+GM_setValue/);
  assert.doesNotMatch(script, /@match.*localhost/);
});

test('Suchseite: Panel erscheint, 👍 landet im Speicher des Userscript-Managers, nicht in der Seite', { skip }, async () => {
  const { w, doc, gm } = run();
  const button = await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('[data-vote$=":1"]'), 3000);
  assert.ok(button, 'Panel mit Stimm-Knöpfen');
  button.click();
  await D.until(() => [...gm.keys()].some(k => k.startsWith('l:') && JSON.parse(gm.get(k)).vote === 1), 3000);
  assert.ok([...gm.keys()].some(k => k.startsWith('l:') && JSON.parse(gm.get(k)).vote === 1));
  assert.equal(w.localStorage.length, 0);
});
