// Nr. 198: Firefox-Paket aus derselben Codebasis (Edge nutzt das Chrome-ZIP, Safari scripts/build-safari.sh).
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const root = path.join(__dirname, '..');
const skip = (spawnSync('zip', ['-v']).status !== 0 || spawnSync('unzip', ['-v']).status !== 0) && 'zip/unzip fehlt';

test('build-firefox.sh: Manifest für Firefox, Hintergrund-Skripte vollständig', { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-ff-')), zip = path.join(dir, 'ff.zip');
  execFileSync('sh', ['scripts/build-firefox.sh', zip], { cwd: root });
  const read = f => execFileSync('unzip', ['-p', zip, f], { encoding: 'utf8' });
  const m = JSON.parse(read('manifest.json')), names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n');
  assert.ok(m.browser_specific_settings.gecko.id);
  assert.equal(m.background.service_worker, undefined);
  assert.equal(m.background.scripts.at(-1), 'background.js');
  assert.ok(m.background.scripts.length > 5);
  for (const f of m.background.scripts) assert.ok(names.includes(f), f);
  assert.ok(m.permissions.includes('alarms') && !m.optional_permissions.includes('alarms'));
  assert.doesNotMatch(read('options.js'), /'alarms', 'notifications'/);
  assert.doesNotMatch(read('manifest.json'), /localhost/);
  fs.rmSync(dir, { recursive: true, force: true });
});
