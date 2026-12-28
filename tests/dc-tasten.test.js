// IDEEN 416: J/K durch die Top-Liste, L = 👍, D = 👎 (jsdom, selbst gebaute Seite).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

test('J/K blättern, L und D bewerten, außerhalb der Liste passiert nichts', { skip }, async () => {
  const chrome = chromeMock();
  const { doc, win } = makePage({ body: searchBody(), chrome });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  const root = () => shadow(doc, 'sm-search');
  const cards = () => [...root().querySelectorAll('.item.hotel')];
  const at = () => cards().findIndex(c => c.contains(root().activeElement));
  const press = (code, mods = {}) => (root().activeElement || doc.body).dispatchEvent(new (win || doc.defaultView).KeyboardEvent('keydown', { code, bubbles: true, composed: true, cancelable: true, ...mods }));
  const likes = () => Object.entries(chrome.data).filter(([k, v]) => k.startsWith('l:') && v.vote).map(([, v]) => v.vote);
  press('KeyL');
  assert.deepEqual(likes(), [], 'ohne Fokus in der Liste keine Stimme');
  press('KeyJ', { altKey: true, shiftKey: true });
  assert.equal(at(), 0);
  press('KeyJ'); assert.equal(at(), 1);
  press('KeyK'); assert.equal(at(), 0);
  press('KeyK'); assert.equal(at(), 0, 'oben ist Schluss');
  press('KeyL');
  await until(() => likes().includes(1));
  await until(() => at() === 0);
  const name = cards()[0].querySelector('a.name').textContent;
  press('KeyD');
  await until(() => likes().includes(-1) || likes().length === 1 && likes()[0] === -1);
  await until(() => at() === 0 && cards()[0].querySelector('a.name').textContent !== name);
});
