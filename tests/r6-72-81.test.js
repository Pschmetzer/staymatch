// R6-72 bis R6-81: Hinweis zu übernommenen Wünschen und Barrierefreiheit im Panel.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

async function search(initial = {}) {
  const chrome = D.chromeMock(initial);
  const page = D.makePage({ body: D.searchBody(), chrome });
  await D.until(() => D.shadow(page.doc, 'sm-search')?.querySelector('.item.hotel'));
  const root = () => D.shadow(page.doc, 'sm-search');
  return { ...page, chrome, root };
}

test('R6-72: Wünsche aus dem Viertel-Finder werden gemeldet, eigene Wahl nimmt den Hinweis weg', { skip }, async () => {
  const { root } = await search({ trip: { savedAt: 5, wishes: ['whole'] }, quick: { wishes: [] } });
  assert.equal(root().querySelector('.sm-wishnote').textContent, 'Wünsche aus dem Viertel-Finder übernommen.');
  root().querySelector('[aria-label="Deine Wünsche"] button[aria-pressed="true"]').click();
  await D.until(() => !root().querySelector('.sm-wishnote'));
  assert.equal(root().querySelector('.sm-wishnote'), null);
});

test('R6-72: ohne Änderung an den Wünschen kein Hinweis', { skip }, async () => {
  const { root } = await search({ trip: { savedAt: 5, wishes: ['whole'] }, quick: { wishes: ['whole'] } });
  assert.equal(root().querySelector('.sm-wishnote'), null);
});

test('R6-73: das Panel ist eine benannte Region, kein Dialog', { skip }, async () => {
  const { root } = await search();
  const box = root().querySelector('.box');
  assert.equal(box.getAttribute('role'), 'region');
  assert.ok(box.getAttribute('aria-label'));
});

test('R6-74: der Panel-Titel ist eine Überschrift', { skip }, async () => {
  const { root } = await search();
  assert.match(root().querySelector('.box h2.brand').textContent, /^StayMatch · Top 3/);
});

test('R6-75: Einklappen-Knopf nennt Zustand und Aktion, auch per Tastenkürzel', { skip }, async () => {
  const { root, doc, w } = await search();
  const btn = () => root().querySelector('.sm-toggle');
  const state = () => [btn().getAttribute('aria-expanded'), btn().getAttribute('aria-label'), btn().textContent];
  assert.deepEqual(state(), ['true', 'Panel einklappen', '–']);
  btn().click();
  assert.deepEqual(state(), ['false', 'Panel ausklappen', '+']);
  doc.body.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyM', altKey: true, shiftKey: true, bubbles: true }));
  assert.deepEqual(state(), ['true', 'Panel einklappen', '–']);
});
