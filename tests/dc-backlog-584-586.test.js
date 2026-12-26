// Backlog 584: leere Namen
const test = require('node:test');
const assert = require('node:assert');
const { bootApp, search, hasDom } = require('./helpers/app-dom');

const two = { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] };
const names = w => [...w.document.querySelectorAll('#people .person input')];
const stored = w => JSON.parse(w.localStorage.getItem('sm_people')).map(p => p.name);
const type = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };

test('584: leerer Name wird beim Verlassen zu „Person 2“', { skip: !hasDom }, () => {
  const w = bootApp({ storage: two });
  const el = names(w)[1];
  el.focus(); type(w, el, '   '); el.blur();
  assert.strictEqual(el.value, 'Person 2');
  assert.deepStrictEqual(stored(w), ['Lena', 'Person 2']);
});

test('584: Enter in leerem Namensfeld füllt ihn, bevor die neue Person entsteht', { skip: !hasDom }, () => {
  const w = bootApp({ storage: two });
  const el = names(w)[1];
  el.focus(); type(w, el, '');
  el.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.deepStrictEqual(stored(w), ['Lena', 'Person 2', 'Person 3']);
});

test('584: schon während des Tippens steht in den Ergebnissen kein leerer Name', { skip: !hasDom }, async () => {
  const w = bootApp({ storage: two });
  await search(w, 'Barcelona');
  const el = names(w)[1];
  el.focus(); type(w, el, '');
  const chips = () => w.document.getElementById('results').textContent;
  const { until } = require('./helpers/app-dom');
  await until(() => chips().includes('Person 2'));
  assert.doesNotMatch(w.document.getElementById('sort').textContent, /Beste für (<|$)/);
});
