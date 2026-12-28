const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// R6-420: Deploy und Release brechen ab, solange das Impressum Platzhalter enthält
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('deploy.sh: Gate greift bei „TODO Nutzer“, nicht beim ausgefüllten Impressum', { skip: process.platform === 'win32' && 'braucht sh' }, () => {
  const gate = /^if \[ -z "\$SKIP_IMPRESSUM_CHECK" \][\s\S]*?^fi$/m.exec(read('scripts/deploy.sh'));
  assert.ok(gate, 'Gate fehlt in scripts/deploy.sh');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-imp-'));
  try {
    fs.mkdirSync(path.join(dir, 'web'));
    const run = (html, env = {}) => {
      fs.writeFileSync(path.join(dir, 'web', 'impressum.html'), html);
      return spawnSync('sh', ['-c', 'set -e\n' + gate[0]], { cwd: dir, env: { PATH: process.env.PATH, ...env } }).status;
    };
    assert.equal(run('<li><b>TODO Nutzer</b></li>'), 1);
    assert.equal(run('<li>Erika Muster</li>'), 0);
    assert.equal(run('<li><b>TODO Nutzer</b></li>', { SKIP_IMPRESSUM_CHECK: '1' }), 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('release.yml prüft das Impressum vor Tests und Bau', () => {
  const y = read('.github/workflows/release.yml');
  const at = y.indexOf("grep -q 'TODO Nutzer' web/impressum.html");
  assert.ok(at > 0 && at < y.indexOf('run: npm test'));
});
