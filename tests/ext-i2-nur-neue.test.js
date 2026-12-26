// A23: Filter „nur neue“ blendet schon angesehene Unterkünfte aus.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

test('„nur neue“: angesehene Unterkunft fällt aus den Top 3, Ausschluss wird genannt, Zurücksetzen holt sie zurück', { skip }, async () => {
  const chrome = D.chromeMock({ 'l:111': { id: '111', visits: 2, lastSeen: Date.now() } });
  const { doc } = D.makePage({ body: D.searchBody(), chrome });
  const root = () => D.shadow(doc, 'sm-search');
  const names = () => [...root().querySelectorAll('.item.hotel a.name')].map(a => a.getAttribute('href').match(/rooms\/(\d+)/)[1]);
  const chip = () => [...root().querySelectorAll('button')].find(b => b.textContent === '👁 nur neue');
  await D.until(() => root()?.querySelector('.item.hotel'));
  assert.ok(names().includes('111'));
  chip().click();
  await D.until(() => !names().includes('111'));
  assert.equal(chip().getAttribute('aria-pressed'), 'true');
  assert.match(root().textContent, /1 von 4 ausgeschlossen, weil: nur neue \(1\)/);
  assert.equal(chrome.data.filters.unseen, true);
  [...root().querySelectorAll('button')].find(b => /zurücksetzen/i.test(b.textContent)).click();
  await D.until(() => names().includes('111'));
  assert.ok(names().includes('111'));
});
