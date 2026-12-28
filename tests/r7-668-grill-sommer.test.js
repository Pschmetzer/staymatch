// R7-668: Im Sommer schlägt das Panel Gruppen den Grill vor (jsdom, synthetische Seite).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

async function tip(checkin, checkout, adults) {
  const url = `https://www.airbnb.de/s/Barcelona/homes?checkin=${checkin}&checkout=${checkout}&adults=${adults}`;
  const page = makePage({ url, body: searchBody(), chrome: chromeMock() });
  await until(() => shadow(page.doc, 'sm-search')?.querySelector('.box .item'));
  const find = () => [...shadow(page.doc, 'sm-search').querySelectorAll('.box button')].find(b => b.textContent.includes('Grill wünschen'));
  return { ...page, find };
}

test('R7-668: Sommer und Gruppe: Vorschlag, erst der Klick setzt den Wunsch', { skip }, async () => {
  const { find, chrome } = await tip('2026-07-01', '2026-07-05', 4);
  assert.ok(find());
  assert.ok(!(await chrome.storage.local.get('quick')).quick?.wishes?.includes('grill'));
  find().click();
  await until(() => !find());
  assert.equal(find(), undefined);
  assert.ok((await chrome.storage.local.get('quick')).quick.wishes.includes('grill'));
});

test('R7-668: kein Vorschlag im Winter oder allein', { skip }, async () => {
  assert.equal((await tip('2026-01-10', '2026-01-14', 4)).find(), undefined);
  assert.equal((await tip('2026-07-01', '2026-07-05', 1)).find(), undefined);
});

test('R7-668: Sommer je Halbkugel, Tropen ohne', { skip }, async () => {
  const { w } = await tip('2026-07-01', '2026-07-05', 4);
  const X = w.StayMatchExtras;
  assert.equal(X.isSummer(48, 7), true);
  assert.equal(X.isSummer(-35, 1), true);
  assert.equal(X.isSummer(-35, 7), false);
  assert.equal(X.isSummer(10, 7), false);
  assert.equal(X.isSummer(null, 8), true);
});
