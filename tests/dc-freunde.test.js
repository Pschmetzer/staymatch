// Freunde-Profile (IDEEN 322).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web } = require('./helpers/app-dom');
const F = require('../web/app-freunde.js');

test('gleicher Name ersetzt Profil, neuer Name kommt dazu', () => {
  const g = [{ name: 'Lena', type: 'chill', av: '🦊' }];
  assert.deepEqual(F.addTo(g, { name: 'lena', type: 'party' }), [{ name: 'lena', type: 'party', av: '🦊' }]);
  assert.equal(F.addTo(g, { name: 'Tom', type: 'party' }).length, 2);
  assert.deepEqual(F.remember([{ name: 'Lena', type: 'chill' }], { name: 'Lena', type: 'party' }), [{ name: 'Lena', type: 'party' }]);
});

test('in der App: merken, später dazuholen, vergessen', { skip: !hasDom && 'jsdom fehlt' }, () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Lena', type: 'party' }] } }), $ = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(web, 'app-freunde.js'), 'utf8'));
  $('friendSave').click();
  w.SMApp.setPeople([{ name: 'Du', type: 'sights' }]);
  w.document.querySelector('[data-add="Lena"]').click();
  assert.deepEqual(Array.from(w.SMApp.people(), p => [p.name, p.type]), [['Du', 'sights'], ['Lena', 'party']]);
  w.document.querySelector('[data-del="Lena"]').click();
  assert.deepEqual(JSON.parse(w.localStorage.getItem('sm_friends')), []);
  assert.deepEqual(w.errors, []);
});
