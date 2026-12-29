// scripts/vor-push.mjs: nur Prüfungen zu geänderten Dateien, kurze Ausgabe
const test = require('node:test');
const assert = require('node:assert');

const load = () => import('../scripts/vor-push.mjs');
const names = (steps) => steps.map(([n]) => n);

test('nur die Prüfungen zu den geänderten Dateien', async () => {
  const { plan } = await load();
  const opts = { exists: () => true, tests: {} };
  assert.deepEqual(names(plan(['docs/ideen-stand/1.md'], opts)), ['Typprüfung', 'check-links']);
  assert.deepEqual(names(plan(['CHANGELOG.md'], opts)), ['Typprüfung', 'build-feed', 'check-links']);
  const app = names(plan(['web/app.html'], opts));
  assert.ok(app.includes('build-app-en') && !app.includes('build-feed'), app.join());
  assert.ok(names(plan(['shared/core.js'], opts)).includes('sync-core'));
});

test('Tests: geänderte Testdateien und alle, die den Dateinamen nennen', async () => {
  const { testsFor } = await load();
  const tests = { 'tests/a.test.js': "path.join(web, 'app-more.js')", 'tests/b.test.js': "'more.js'", 'tests/c.test.js': '' };
  assert.deepEqual(testsFor(['web/app-more.js'], tests), ['tests/a.test.js']);
  assert.deepEqual(testsFor(['tests/c.test.js'], tests), ['tests/c.test.js']);
});

test('rot: höchstens 60 Zeilen, rote Testfälle mit Fehlertext', async () => {
  const { report, shorten } = await load();
  const many = Array.from({ length: 200 }, (_, i) => `Zeile ${i}`);
  assert.ok(report([{ name: 'A', lines: many }, { name: 'B', lines: many }]).split('\n').length <= 60);
  assert.ok(report(Array.from({ length: 90 }, (_, i) => ({ name: `S${i}`, lines: many }))).split('\n').length <= 60);
  const tap = "ok 1 - gut\nnot ok 2 - kaputt\n  ---\n  location: 'x.test.js:3'\n  error: 'falsch'\n  ...\n# fail 1";
  assert.deepEqual(shorten('Tests', tap), ['not ok 2 - kaputt', "  location: 'x.test.js:3'", "  error: 'falsch'"]);
});
