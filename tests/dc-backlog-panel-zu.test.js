// Backlog IDEEN 561 [dc-task:3854547194]: ✕ bleibt beim Blättern zu, bis die Person das Panel zurückholt.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const { makePage, searchBody, cardHtml, shadow, until, sleep } = D;
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

const BASE = '/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4';
const NEXT = [{ id: '555', price: 300, rating: '4.7' }, { id: '666', price: 350, rating: '4.6' }];

async function closed() {
  const page = makePage({ body: searchBody() });
  await until(() => shadow(page.doc, 'sm-search')?.querySelector('.box'));
  shadow(page.doc, 'sm-search').querySelector('button[aria-label="Schließen"]').click();
  assert.equal(page.doc.getElementById('sm-search'), null);
  return page;
}
async function goto({ w, doc, api }, url) {
  w.history.pushState({}, '', url);
  doc.querySelector('main').innerHTML = NEXT.map(cardHtml).join('');
  await api.route();
  await sleep(100);
}
const box = doc => shadow(doc, 'sm-search')?.querySelector('.box');

test('✕: nächste Seite derselben Suche baut das Panel nicht wieder auf, Plaketten kommen weiter', { skip }, async () => {
  const page = await closed();
  await goto(page, BASE + '&items_offset=18');
  assert.equal(box(page.doc), undefined);
  assert.ok(await until(() => page.doc.querySelector('[data-staymatch-badge]')), 'Plaketten fehlen');
});

test('✕: eine neue Suche zeigt das Panel wieder', { skip }, async () => {
  const page = await closed();
  await goto(page, '/s/Madrid/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4');
  assert.ok(await until(() => box(page.doc)));
});

test('✕: Alt+Shift+M holt das Panel zurück und es bleibt beim Blättern', { skip }, async () => {
  const page = await closed();
  page.doc.dispatchEvent(new page.w.KeyboardEvent('keydown', { code: 'KeyM', altKey: true, shiftKey: true, bubbles: true }));
  assert.ok(await until(() => box(page.doc)));
  await goto(page, BASE + '&items_offset=18');
  assert.ok(await until(() => box(page.doc)));
});
