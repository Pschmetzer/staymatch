// R6-41 ff.: Bedienung des Panels (jsdom, synthetische Seite, kein echtes Airbnb).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until, sleep } = D;
test.after(D.closeAll);

async function open(opts = {}) {
  const page = makePage({ body: searchBody(), chrome: chromeMock(), ...opts });
  await until(() => shadow(page.doc, 'sm-search')?.querySelector('.box .item'));
  return page;
}
const root = doc => shadow(doc, 'sm-search');
const box = doc => root(doc)?.querySelector('.box');
const button = (doc, re) => [...box(doc).querySelectorAll('button')].find(b => re.test(b.textContent));

test('R6-41: Fokus und Scrollstand bleiben nach einem Klick, der das Panel neu baut', { skip }, async () => {
  const { doc } = await open();
  for (const re of [/Vergleich/, /Top 5 zeigen/]) {
    const b = button(doc, re);
    b.focus();
    box(doc).scrollTop = 120;
    b.click();
    await sleep(60);
    const a = root(doc).activeElement;
    assert.ok(a && a !== b && a.isConnected, `Fokus nach ${re}`);
    assert.equal(a.dataset.key || a.textContent, b.dataset.key || b.textContent);
    assert.equal(box(doc).scrollTop, 120);
  }
});

test('R6-41: verschwindet der gedrückte Knopf, bleibt der Fokus im Panel', { skip }, async () => {
  const { doc } = await open();
  button(doc, /ab 4,7/).click();
  const reset = await until(() => button(doc, /Filter zurücksetzen/));
  reset.focus();
  reset.click();
  await until(() => !button(doc, /Filter zurücksetzen/));
  assert.ok(box(doc).contains(root(doc).activeElement) || root(doc).activeElement === box(doc));
});
