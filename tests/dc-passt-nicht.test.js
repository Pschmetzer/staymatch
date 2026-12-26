// I-135: „Passt nicht?“ an jeder Ergebniskarte: Grund wählen, Gewichte ändern sich, Rückgängig stellt sie her.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, hasDom, web } = require('./helpers/app-dom.js');
require(path.join(web, 'core.js'));
require(path.join(web, 'i18n.js'));
require(path.join(web, 'scoring.js'));
const SM = globalThis.StayMatch;

test('missAdjust: „zu wenig“ stärkt nur Fans, „zu viel“ dämpft alle, Grenzen ±1', () => {
  const ppl = [{ name: 'A', type: 'party' }, { name: 'B', type: 'chill' }];
  const wa = SM.weightsOf(ppl[0]), wb = SM.weightsOf(ppl[1]);
  const more = SM.missAdjust(ppl, 'party', 1);
  assert.ok(more[0].custom ? more[0].custom.party === 1 : wa.party === 1);
  assert.equal(SM.weightsOf(more[1]).party, wb.party, 'Chill mag keine Bars: bleibt');
  const less = SM.missAdjust(ppl, 'party', -1);
  assert.equal(SM.weightsOf(less[0]).party, Math.round((wa.party - 0.3) * 10) / 10);
  assert.ok(SM.weightsOf(less[1]).party >= -1);
});

test('Karte: Grund wählen ändert die Gewichte, Rückgängig stellt sie wieder her', { skip: !hasDom }, async () => {
  const w = bootApp();
  for (const f of ['insights.js', 'app-more.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  await search(w, 'Barcelona');
  const d = w.document, people = () => JSON.stringify(w.SMApp.people().map(p => w.StayMatch.weightsOf(p)));
  const before = people();
  const btn = d.querySelector('#results button[data-miss]');
  btn.click();
  const box = d.querySelector('.missbox');
  assert.ok(box && btn.getAttribute('aria-expanded') === 'true');
  assert.equal(d.activeElement, box.querySelector('button'));
  const reason = box.querySelector('button[data-k]');
  assert.ok(reason, 'mindestens ein Grund');
  reason.click();
  assert.notEqual(people(), before);
  assert.equal(d.getElementById('missMsg').hidden, false);
  d.querySelector('#missMsg button').click();
  await until(() => people() === before);
  assert.deepEqual(w.errors, []);
  w.close();
});
