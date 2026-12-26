// R5-176: Endpreis aus dem Buchungsbereich merken, in der Suche zeigen oder auf die Detailseite verweisen.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
require('../extension/import.js');
const I = globalThis.StayMatchImport;
test.after(D.closeAll);
const URL0 = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4';
const lines = doc => [...(shadow(doc, 'sm-search')?.querySelectorAll('.final') || [])].map(e => e.textContent);

test('Suche: gemerkter Endpreis für dieselben Daten, sonst Hinweis auf die Detailseite', { skip }, async () => {
  const listing = (id, finalPrice) => ({ id, visits: 1, lastSeen: Date.now(), finalPrice });
  const same = { total: 777, currency: '€', checkin: '2026-05-01', checkout: '2026-05-05', guests: 4, at: Date.UTC(2026, 3, 2, 12) };
  const chrome = chromeMock({ 'l:111': listing('111', same), 'l:222': listing('222', { ...same, checkin: '2026-06-01' }) });
  const { doc } = makePage({ body: searchBody(), chrome, url: URL0 });
  const found = await until(() => lines(doc).length >= 3 && lines(doc));
  assert.equal(found.filter(x => /Endpreis inkl\. Gebühren: 777/.test(x)).length, 1);
  assert.equal(found.filter(x => x === 'Endpreis auf Detailseite prüfen').length, found.length - 1);
});

test('Suche ohne Reisedaten: keine Endpreis-Zeile', { skip }, async () => {
  const { doc } = makePage({ body: searchBody(), chrome: chromeMock(), url: 'https://www.airbnb.de/s/Barcelona/homes' });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.item'));
  assert.deepEqual(lines(doc), []);
});

test('Import behält finalPrice, der Teilen-Export lässt ihn weg', () => {
  const f = { total: 500, currency: '€', checkin: '2026-05-01', checkout: '2026-05-05', guests: 2, at: 1, evil: 'x' };
  const parsed = I.parseImport(JSON.stringify({ listings: { 111: { id: '111', title: 'A', url: 'https://www.airbnb.de/rooms/111', finalPrice: f } } }));
  const item = parsed.entries[0];
  assert.equal(item.finalPrice.total, 500);
  assert.equal(item.finalPrice.evil, undefined);
  assert.equal(I.sanitizeListings({ 111: item })['111'].finalPrice, undefined);
});
