// I-144: Alt+Shift+P bringt den Tastaturfokus ins Panel und wieder zurück auf die Seite. Die Rolle bleibt „region“ (R6-73).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

test('Alt+Shift+P: ins Panel und zurück, auch eingeklappt', { skip }, async () => {
  const chrome = D.chromeMock({});
  const { doc, w } = D.makePage({ body: D.searchBody() + '<button id="page">Seite</button>', chrome });
  await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  const root = D.shadow(doc, 'sm-search'), box = () => root.querySelector('.box');
  const press = code => doc.activeElement.dispatchEvent(new w.KeyboardEvent('keydown', { code, altKey: true, shiftKey: true, bubbles: true, composed: true }));
  doc.getElementById('page').focus();
  press('KeyP');
  assert.equal(root.activeElement, box());
  press('KeyP');
  assert.equal(doc.activeElement.id, 'page');
  press('KeyM'); // eingeklappt: Fokus auf den Ausklappen-Knopf
  press('KeyP');
  assert.equal(root.activeElement, box().querySelector('[data-key="toggle"]'));
});
