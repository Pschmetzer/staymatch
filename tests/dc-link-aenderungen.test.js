// IDEEN 834: Änderungen gegenüber der vorigen Version der Gruppe markieren.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, search, until, web } = require('./helpers/app-dom');
const X = require('../web/app-reise.js');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('Typwechsel, neue und fehlende Personen; fremde Gruppe bleibt ohne Vergleich', () => {
  const run = (a, b) => X.groupChanges(a, b, p => p.type, SM.weightsOf);
  const old = [{ name: 'Tom', type: 'chill' }, { name: 'Jan', type: 'food' }];
  assert.deepEqual(run(old, [{ name: 'tom ', type: 'party' }, { name: 'Mia', type: 'chill' }]).map(c => c.kind), ['type', 'added', 'removed']);
  assert.deepEqual(run(old, [{ name: 'Du', type: 'party' }]), []);
  assert.deepEqual(run(old, old), []);
});

test('Ein Teilen-Link zeigt „Tom: Chill → Party“, Rückgängig nimmt den Hinweis weg', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  const people = [{ name: 'Tom', type: 'party' }, { name: 'Lena', type: 'chill' }];
  const hash = SM.shareEncode({ c: 'Rom', fairness: 0.6, people, wishes: [] });
  const w = bootApp({ url: 'http://localhost/app#t=' + hash, storage: { sm_people: [{ name: 'Tom', type: 'chill' }, { name: 'Lena', type: 'chill' }] } });
  w.eval(fs.readFileSync(path.join(web, 'app-reise.js'), 'utf8'));
  await until(() => !w.document.getElementById('linkDiff').hidden);
  assert.match(w.document.getElementById('linkDiff').textContent, /Tom: Chill → Party$/);
  w.document.getElementById('undoBtn').click();
  assert.equal(w.document.getElementById('linkDiff').hidden, true);
});

test('IDEEN 835: jede Karte hat „Fehlt hier was?“ mit dem OSM-Editor an ihrer Stelle', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  const w = bootApp();
  w.eval(fs.readFileSync(path.join(web, 'app-reise.js'), 'utf8'));
  await search(w, 'Rom');
  await until(() => w.document.querySelector('.xmissing a'));
  const links = [...w.document.querySelectorAll('.xmissing a')];
  assert.equal(links.length, w.document.querySelectorAll('#results article').length);
  assert.match(links[0].href, /openstreetmap\.org\/edit\?editor=id#map=18\/41\.\d{5}\/12\.\d{5}$/);
});
