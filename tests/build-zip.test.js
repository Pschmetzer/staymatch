// Release-ZIP: keine Entwicklungs-Adresse (localhost) in Manifest und core.js; der Ordner extension/ behält sie.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const has = cmd => { try { execFileSync(cmd, ['-v'], { stdio: 'ignore' }); return true; } catch { return false; } };
const skip = !(has('zip') && has('unzip')) && 'zip/unzip fehlt';

test('build-plugin-zip.sh: ZIP ohne localhost, check-zip.mjs schlägt sonst an', { skip }, t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-zip-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const zip = path.join(tmp, 'p.zip');
  execFileSync('sh', [path.join(root, 'scripts', 'build-plugin-zip.sh'), zip], { stdio: 'ignore' });
  const read = f => execFileSync('unzip', ['-p', zip, f], { encoding: 'utf8' });
  for (const f of ['manifest.json', 'core.js']) assert.ok(!read(f).includes('localhost'), f);
  assert.deepEqual(JSON.parse(read('manifest.json')).content_scripts[1].matches, ['https://staymatch.pro/*', 'https://staymatch-tau.vercel.app/*']);
  assert.doesNotMatch(read('core.js'), /STAYMATCH_ORIGINS/); // R6-153: die Brücken-Adressen stehen nur im Manifest
  // Quelle unverändert
  assert.ok(fs.readFileSync(path.join(root, 'extension', 'manifest.json'), 'utf8').includes('http://localhost:8765/*'));

  const check = file => execFileSync('node', [path.join(root, '.github', 'scripts', 'check-zip.mjs'), file], { cwd: root, stdio: 'pipe' });
  check(zip);
  // Gegenprobe: ungefilterter Ordner als ZIP wird abgelehnt
  const bad = path.join(tmp, 'bad.zip');
  execFileSync('zip', ['-qr', '-X', bad, '.', '-x', '.*', '-x', '*/.*'], { cwd: path.join(root, 'extension') });
  assert.throws(() => check(bad), e => /localhost.*manifest\.json/.test(String(e.stderr)));
});

// R5-141: derselbe Stand ergibt dasselbe ZIP, auch zu anderer Zeit und in anderer Zeitzone
test('build-plugin-zip.sh: zwei Bauten sind Byte für Byte gleich', { skip }, async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-zip-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const build = (name, TZ) => {
    const zip = path.join(tmp, name);
    execFileSync('sh', [path.join(root, 'scripts', 'build-plugin-zip.sh'), zip], { stdio: 'ignore', env: { ...process.env, TZ } });
    return fs.readFileSync(zip);
  };
  const a = build('a.zip', 'UTC');
  await new Promise(r => setTimeout(r, 2100)); // ZIP-Zeitstempel haben eine Auflösung von 2 Sekunden
  assert.ok(a.equals(build('b.zip', 'Asia/Tokyo')));
});

// R6-466: die ZIP-Version muss auch zu package.json passen
test('check-zip.mjs: abweichende package.json-Version wird gemeldet', { skip }, t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-zip-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const zip = path.join(tmp, 'p.zip');
  execFileSync('sh', [path.join(root, 'scripts', 'build-plugin-zip.sh'), zip], { stdio: 'ignore' });
  fs.mkdirSync(path.join(tmp, 'extension'));
  fs.copyFileSync(path.join(root, 'extension', 'manifest.json'), path.join(tmp, 'extension', 'manifest.json'));
  fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ version: '9.9.9' }));
  assert.throws(() => execFileSync('node', [path.join(root, '.github', 'scripts', 'check-zip.mjs'), zip], { cwd: tmp, stdio: 'pipe' }),
    e => /package\.json 9\.9\.9/.test(String(e.stderr)));
});
