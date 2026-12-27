// R6-502: Anker-Slugs von check-links.mjs gegen bekannte GitHub-Beispiele.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const scripts = path.join(__dirname, '..', '.github', 'scripts');
const load = () => import(pathToFileURL(path.join(scripts, 'anchors.mjs')));

test('slug: Umlaute, Emoji, Satzzeichen und Markdown wie bei GitHub', async () => {
  const { slug } = await load();
  for (const [heading, want] of [
    ['Wie wir rechnen', 'wie-wir-rechnen'],
    ['Überblick & Ziele', 'überblick--ziele'],
    ['Straße, Café: Zürich?', 'straße-café-zürich'],
    ['U\u0308ber uns', 'u\u0308ber-uns'], // zerlegter Umlaut bleibt
    ['🚀 Schnellstart', '-schnellstart'],
    ['⚙️ Optionen', '\uFE0F-optionen'], // GitHub behält den Variantenwähler
    ['Datenschutz (DSGVO)', 'datenschutz-dsgvo'],
    ['R6-502: Test', 'r6-502-test'],
    ['`npm run check:links`', 'npm-run-checklinks'],
    ['**Wichtig** und _leise_', 'wichtig-und-leise'],
    ['Parameter price_max und __init__', 'parameter-price_max-und-init'],
    ['[Lizenz](LICENSE) & Dank', 'lizenz--dank'],
  ]) assert.equal(slug(heading), want, heading);
});

test('anchorsIn: doppelte Überschriften zählen hoch, Codeblöcke nicht mit', async () => {
  const { anchorsIn } = await load();
  const md = '# Test\n\n```sh\n# Kommentar\n# Test\n```\n\n## Test\r\n\n### Test-1\n\n## Test ##\n';
  assert.deepEqual([...anchorsIn(md)], ['test', 'test-1', 'test-1-1', 'test-2']);
});

test('check-links: falscher Anker gibt Exit 1, doppelte Überschrift ist mit -1 erreichbar', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-anker-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (links) => {
    fs.writeFileSync(path.join(dir, 'a.md'), `## Über uns\n\n## Über uns\n\n${links}\n`);
    return spawnSync(process.execPath, [path.join(scripts, 'check-links.mjs')], { cwd: dir, encoding: 'utf8' });
  };
  const ok = run('[1](#über-uns) [2](#%C3%BCber-uns-1) [3](a.md#über-uns)');
  assert.equal(ok.status, 0, ok.stderr);
  const bad = run('[x](#über-uns-2) [y](a.md#ueber-uns)');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /#über-uns-2/);
  assert.match(bad.stderr, /#ueber-uns/);
});
