// Die neuen Angaben je Person und die Auswahl „Gruppenwert“ in der App (jsdom)
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/app-dom.js');
const skip = !D.hasDom && 'jsdom nicht installiert (npm install --prefix tests)';

const open = storage => {
  const w = D.bootApp({ storage: { sm_people: [{ name: 'Ada', type: 'chill' }, { name: 'Ben', type: 'party' }], ...storage } });
  return { w, doc: w.document };
};
const saved = w => JSON.parse(w.localStorage.getItem('sm_people'));
const pick = (w, sel, value) => { sel.value = value; sel.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('⚙️: Flexibilität wird je Person gemerkt', { skip }, () => {
  const { w, doc } = open();
  doc.querySelectorAll('#people .tunebtn')[1].click();
  const sel = doc.querySelector('#people [data-flexible]');
  assert.ok(sel.labels[0].textContent);
  pick(w, sel, '1');
  assert.equal(saved(w)[1].flex, 1);
  pick(w, sel, '0');
  assert.equal(saved(w)[1].flex, undefined);
});

test('„Gruppenwert“: Nash blendet den Fairness-Regler aus und bleibt nach dem Neuladen', { skip }, () => {
  const { w, doc } = open({ sm_mode: 'nash' });
  const sel = doc.getElementById('gmode');
  assert.equal(sel.value, 'nash');
  assert.equal(doc.getElementById('fairCtl').hidden, true);
  assert.match(doc.getElementById('gmodeInfo').textContent, /60\/40/);
  pick(w, sel, '');
  sel.onchange();
  assert.equal(doc.getElementById('fairCtl').hidden, false);
  assert.equal(w.localStorage.getItem('sm_mode'), '');
});

test('⚙️: „Nächte dabei“ wird je Person gemerkt, Unsinn verworfen', { skip }, () => {
  const { w, doc } = open();
  doc.querySelectorAll('#people .tunebtn')[1].click();
  const input = doc.querySelector('#people [data-nights]');
  assert.ok(input.labels[0].textContent);
  pick(w, input, '2'); input.onchange();
  assert.equal(saved(w)[1].nights, 2);
  pick(w, input, '-1'); input.onchange();
  assert.equal(saved(w)[1].nights, undefined);
});

test('Enter in einem Auswahlfeld startet die Suche (dc-task:3472173113)', { skip }, () => {
  const { w, doc } = open();
  let sent = 0;
  doc.getElementById('f').addEventListener('submit', () => sent++);
  for (const id of ['budgetMode', 'currency', 'maxcenter']) doc.getElementById(id).dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.equal(sent, 3);
});
