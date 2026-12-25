// R6-52 bis R6-61: Suchpanel (Kopieren, Links, Tasten, 👍/👎, Gruppierung, Hinweise, Budget, Gäste, Preis).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until, sleep } = D;
test.after(D.closeAll);

const BASE = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=2';
async function open(store = {}, url = BASE, extra = {}) {
  const page = makePage({ body: searchBody(), chrome: chromeMock(store), url, ...extra });
  const box = () => shadow(page.doc, 'sm-search')?.querySelector('.box');
  assert.ok(await until(box), 'Panel fehlt');
  return { ...page, box, btn: text => [...box().querySelectorAll('button')].find(b => b.textContent.includes(text)) };
}
async function copy(p) {
  let copied = null;
  Object.defineProperty(p.w.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } }, configurable: true });
  p.btn('kopieren').click();
  await until(() => copied);
  return copied;
}

test('R6-52: Kopiertext nennt das Budget pro Nacht im Direkt-Modus', { skip }, async () => {
  const p = await open({ quick: { budgetNight: 120, budgetCurrency: '€', wishes: [] } });
  assert.match(await copy(p), /Budget 120 €\/Nacht/);
});
