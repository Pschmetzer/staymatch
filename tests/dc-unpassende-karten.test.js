// IDEEN 536: Karten mit zu wenig Betten, unter 4,5 Sternen oder über Budget werden ausgegraut.
const test = require('node:test');
const assert = require('node:assert');
const D = require('./helpers/dom.js');

const skip = D.JSDOM ? false : 'jsdom fehlt (npm install --prefix tests)';
const cardOf = (doc, id) => [...doc.querySelectorAll('[data-testid="card-container"]')].find(c => c.querySelector(`a[href*="/rooms/${id}"]`));
test.after(D.closeAll);

test('ausgegraut: zu wenig Betten, unter 4,5 Sterne, über Budget; die Plakette bleibt voll sichtbar', { skip }, async () => {
  const cards = [
    { id: '111', price: 600, rating: '4.90', count: 100, beds: 5 },
    { id: '222', price: 600, rating: '4.90', count: 100, beds: 2, bedrooms: 1 },
    { id: '333', price: 600, rating: '4.20', count: 100, beds: 5 },
    { id: '444', price: 1100, rating: '4.90', count: 100, beds: 5 },
  ];
  const trip = { savedAt: 1, city: 'Barcelona', people: ['a', 'b', 'c', 'd'], nights: 4, budget: 700, checkin: '2026-05-01', areas: [] };
  const { doc } = D.makePage({ body: D.searchBody(cards), chrome: D.chromeMock({ trip }) });
  await D.until(() => doc.querySelectorAll('[data-staymatch-badge]').length === 4);
  const dim = id => cardOf(doc, id).firstElementChild.style.opacity;
  assert.equal(dim('111'), '');
  for (const id of ['222', '333', '444']) assert.equal(dim(id), '0.35', id);
  // IDEEN 539: Kurzgrund steht in der Plakette, nicht nur im Tooltip
  const badge = id => cardOf(doc, id).querySelector('[data-staymatch-badge]');
  assert.match(badge('111').textContent, /^(#[123] )?\d+$/);
  assert.match(badge('222').textContent, /^(#[123] )?\d+ · zu wenig Betten$/);
  assert.match(badge('333').textContent, /^(#[123] )?\d+ · unter 4,5 ★$/);
  assert.match(badge('444').textContent, /^(#[123] )?\d+ · zu teuer$/);
  assert.match(badge('444').getAttribute('aria-label'), /zu teuer/);
  for (const id of ['111', '222', '333', '444']) {
    assert.equal(cardOf(doc, id).style.opacity, '', 'Karte selbst nie durchsichtig');
    assert.equal(cardOf(doc, id).querySelector('[data-staymatch-badge]').style.opacity, '');
  }
});
