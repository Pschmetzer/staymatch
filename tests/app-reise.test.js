// Rund um die Reise (I-246, I-257 bis I-265): Rechnungen und Panel aus web/app-reise.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, hasDom, web } = require('./helpers/app-dom.js');
const T = require('../web/app-reise.js');

const boot = opt => { const w = bootApp(opt); w.eval(fs.readFileSync(path.join(web, 'app-reise.js'), 'utf8') + '\n//# sourceURL=app-reise.js'); return w; };
const dom = { skip: !hasDom && 'jsdom fehlt' };

test('Countdown: vor, während und nach der Reise', () => {
  assert.deepEqual(T.countdown('2027-03-10', '2027-03-14', '2027-03-01'), { phase: 'before', days: 9 });
  assert.deepEqual(T.countdown('2027-03-10', '2027-03-14', '2027-03-10'), { phase: 'during', days: 4 });
  assert.deepEqual(T.countdown('2027-03-10', '2027-03-14', '2027-03-15'), { phase: 'after', days: 1 });
  assert.equal(T.countdown('', '2027-03-14', '2027-03-01'), null);
});

test('Panel: erst mit Ergebnissen sichtbar, zählt die Tage bis zur Stadt', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  assert.equal($('reise').hidden, true);
  await search(w, 'Lissabon');
  assert.equal($('reise').hidden, false);
  assert.match($('rCount').textContent, /Noch 2[78] Tage bis Lissa?b/);
});
