// Mehrere Reisen verwalten (IDEEN 109): speichern, laden, ersetzen, löschen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web } = require('./helpers/app-dom');
const dom = { skip: !hasDom && 'jsdom fehlt' };

const boot = storage => { const w = bootApp({ storage }); w.eval(fs.readFileSync(path.join(web, 'app-trips.js'), 'utf8')); return w; };
const saved = w => JSON.parse(w.localStorage.getItem('sm_saved_trips'));
const change = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('zwei Reisen speichern und hin- und herwechseln', dom, () => {
  const w = boot({ sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] }), $ = id => w.document.getElementById(id);
  const save = (city, budget, name) => { $('city').value = city; $('budget').value = budget; $('tripName').value = name; $('tripSave').click(); };
  save('Wien', '900', 'Mädelstrip');
  w.SMApp.setPeople([{ name: 'Mia', type: 'sights' }]);
  save('Prag', '500', '');
  assert.deepEqual(saved(w).map(x => [x.name.startsWith('Prag '), x.form.c, x.people.length]), [[false, 'Wien', 2], [true, 'Prag', 1]]);
  w.SMApp.run = () => {};
  change(w, $('trip'), '0');
  assert.equal($('city').value, 'Wien');
  assert.equal($('budget').value, '900');
  assert.deepEqual(Array.from(w.SMApp.people(), p => p.name), ['Lena', 'Tom']);
  assert.match($('undoMsg').textContent, /Mädelstrip/);
  $('undoBtn').click();
  assert.equal($('city').value, 'Prag');
  assert.deepEqual(w.errors, []);
});

test('gleicher Name ersetzt, Löschen fragt nach, Kaputtes wird verworfen', dom, () => {
  const w = boot({ sm_saved_trips: [null, { name: 'x' }, { name: 'y', form: {}, people: [] }] }), $ = id => w.document.getElementById(id);
  assert.equal($('trip').options.length, 1);
  $('city').value = 'Wien'; $('tripName').value = 'A'; $('tripSave').click(); $('tripName').value = 'A'; $('tripSave').click();
  assert.equal(saved(w).length, 1);
  assert.match($('tripMsg').textContent, /ersetzt/);
  $('tripDel').click();
  assert.equal(saved(w).length, 1, 'erster Klick fragt nur nach');
  $('tripDel').click();
  assert.equal(saved(w).length, 0);
});
