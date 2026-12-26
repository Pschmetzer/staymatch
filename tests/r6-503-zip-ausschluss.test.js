// R6-503: build-plugin-zip.sh packt keine versteckten Dateien, Tests, Maps oder Editor-Reste ein.
// Gebaut wird aus einer Wegwerf-Kopie (das Skript wechselt in seinen eigenen Ordner), extension/ bleibt unberührt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const has = (cmd) => { try { execFileSync(cmd, ['-v'], { stdio: 'ignore' }); return true; } catch { return false; } };
const skip = !(has('zip') && has('unzip')) && 'zip/unzip fehlt';

test('build-plugin-zip.sh: Müll in extension/ landet nicht im ZIP', { skip }, (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-zip-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.cpSync(path.join(root, 'extension'), path.join(tmp, 'extension'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'scripts'));
  fs.copyFileSync(path.join(root, 'scripts', 'build-plugin-zip.sh'), path.join(tmp, 'scripts', 'build-plugin-zip.sh'));
  const junk = ['.DS_Store', 'icons/.DS_Store', '.git/config', 'icons/.cache/x.png', '__MACOSX/icons/x', 'parse.test.js', 'icons/a.test.js',
    'core.js.map', 'icons/b.map', 'popup.js~', 'icons/.popup.js.swp', 'options.js.swp'];
  for (const f of junk) {
    fs.mkdirSync(path.dirname(path.join(tmp, 'extension', f)), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'extension', f), 'x');
  }
  const zip = path.join(tmp, 'p.zip');
  execFileSync('sh', [path.join(tmp, 'scripts', 'build-plugin-zip.sh'), zip], { stdio: 'pipe' });
  const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter(Boolean);
  assert.deepEqual(names.filter((n) => junk.includes(n)), []);
  // Gegenprobe: die echten Dateien sind drin
  for (const f of ['manifest.json', 'core.js', 'popup.js', 'icons/128.png']) assert.ok(names.includes(f), f);
});
