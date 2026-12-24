// Namensfeld: Grenze, kein Browser-Autofill, Vorschläge aus früheren Gruppen (nur lokal)
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };

test('Namensfeld: maxlength, autocomplete aus, Vorschläge aus Gruppen ohne Doppelte und Standardnamen', dom, () => {
  const w = bootApp({ storage: {
    sm_people: [{ name: 'Du', type: 'chill' }, { name: 'Person 2', type: 'party' }],
    sm_groups: [{ name: 'a', people: [{ name: 'Lena', type: 'party' }, { name: 'Person 3', type: 'chill' }] }, { name: 'b', people: [{ name: 'lena', type: 'food' }, { name: '<b>Tom</b>', type: 'chill' }] }],
    sm_prevgroup: { name: 'v', people: [{ name: 'Mia', type: 'sights' }] } } });
  const d = w.document, input = d.querySelector('#people .person input');
  assert.equal(input.getAttribute('maxlength'), '40');
  assert.equal(input.getAttribute('autocomplete'), 'off');
  assert.equal(input.getAttribute('list'), 'nameSuggest');
  const opts = [...d.querySelectorAll('#nameSuggest option')].map(o => o.value);
  assert.deepEqual(opts, ['Lena', '<b>Tom</b>', 'Mia']);
  assert.equal(d.querySelector('#nameSuggest b'), null, 'Namen werden nicht als HTML gelesen');
  assert.deepEqual(w.errors, []);
});

test('Namensfeld: ohne gespeicherte Gruppen bleibt die Liste leer', dom, () => {
  const w = bootApp({ storage: { sm_groups: '"kaputt"', sm_prevgroup: '5' } });
  assert.equal(w.document.querySelectorAll('#nameSuggest option').length, 0);
  assert.deepEqual(w.errors, []);
});
