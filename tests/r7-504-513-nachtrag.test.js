// R7-505/506/508/513: Nachträge zu schon gebauten Punkten. Synthetische Daten.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/extras.js');
const { StayMatchExtras: X } = globalThis;
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

const CARDS = (night, n = 5) => Array.from({ length: n }, (_, i) => ({ id: String(500 + i), price: 100 + i * 20, night, rating: '4.80', count: 60 }));
const panel = async cards => {
  const { doc } = makePage({ body: searchBody(cards, false), chrome: chromeMock({}) });
  return until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
};

test('R7-505 Nachtpreise ohne Gebühren: Hinweis steht sichtbar im Panel, nicht eingeklappt', { skip }, async () => {
  const box = await panel(CARDS(true));
  const hint = box.querySelector('.sm-totalswitch');
  assert.match(hint.textContent, /Gesamtpreis anzeigen/);
  assert.equal(hint.closest('details'), null);
  assert.equal(box.textContent.split('Gesamtpreis anzeigen').length, 2);
  assert.equal((await panel(CARDS(false))).querySelector('.sm-totalswitch'), null);
});

test('R7-506 Verschiebe-Links: Mediane bei Anreise ±1 Tag werden verglichen', () => {
  const e = (ci, med, nights = 3) => ({ path: '/s/X', ci, nights, med, cur: '€' });
  const now = e('2026-05-05', 100);
  const notes = log => X.priceHistoryNotes(log, now).filter(t => t.startsWith('Anreise'));
  assert.deepEqual(notes([e('2026-05-04', 90), e('2026-05-06', 120)]), [
    'Anreise 2026-05-04: Mitte 90 € pro Nacht, 10 % günstiger als bei dieser Suche',
    'Anreise 2026-05-06: Mitte 120 € pro Nacht, 20 % teurer als bei dieser Suche']);
  assert.match(notes([e('2026-05-06', 101)])[0], /etwa wie/);
  assert.deepEqual(notes([e('2026-05-07', 90), e('2026-05-04', 90, 5), { ...e('2026-05-04', 90), path: '/s/Y' }]), []);
});

test('R7-508 Preisanker steht im Panel-Kopf, ab 8 Preisen', { skip }, async () => {
  const box = await panel(CARDS(false, 9));
  const anchor = box.querySelector('.sm-anchor');
  assert.match(anchor.textContent, /Preisrahmen pro Nacht/);
  assert.equal(anchor.closest('details'), null);
  assert.equal(box.textContent.split('Preisrahmen pro Nacht').length, 2);
  assert.equal((await panel(CARDS(false, 5))).querySelector('.sm-anchor'), null);
});

test('R7-513 Putzliste-Warnung nur bei hoher Reinigungsgebühr', () => {
  const x = { fees: { cleaning: 40, currency: '€' }, chores: ['Geschirr', 'Müll'] };
  const warns = total => X.roomNotes(x, { total }).warn.some(w => /Putzliste/.test(w));
  assert.equal(warns(400), true);
  assert.equal(warns(401), false);
  assert.equal(warns(null), true);
});
