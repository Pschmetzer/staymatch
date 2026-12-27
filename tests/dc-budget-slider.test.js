// Budget-Schieberegler (IDEEN 111): Feld und Regler laufen mit, die Rechnung darunter sofort.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, hasDom } = require('./helpers/app-dom');
const dom = { skip: !hasDom && 'jsdom fehlt' };

const set = (w, el, v, type) => { el.value = v; el.dispatchEvent(new w.Event(type, { bubbles: true })); };

test('Schieben setzt Budget und Rechnung, Tippen und Einheit ziehen den Regler nach', dom, () => {
  const w = bootApp(), $ = id => w.document.getElementById(id), r = $('budgetRange');
  set(w, r, '800', 'input');
  assert.equal($('budget').value, '800');
  assert.match($('budgetInfo').textContent, /200 € pro Nacht/);
  set(w, $('budget'), '9000', 'input');
  assert.deepEqual([r.value, r.max], ['9000', '9000']);
  set(w, $('budgetMode'), 'night', 'change');
  assert.deepEqual([r.value, r.step], [String(w.budgetVal()), '10']);
  set(w, r, '0', 'input');
  assert.equal($('budget').value, '');
  assert.equal(r.getAttribute('aria-valuetext'), 'kein Preisfilter');
});

test('gespeichertes Budget steht beim Laden auch auf dem Regler', dom, () => {
  const w = bootApp({ storage: { sm_form: { b: 1200, bm: 'total' } } });
  assert.equal(w.document.getElementById('budgetRange').value, '1200');
});
