// R5-169 bis R5-175: Plugin-Punkte (jsdom, selbst gebaute Seiten, kein echtes Airbnb).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, DEFAULT, shadow, until, sleep } = D;
test.after(D.closeAll);

const cardOf = (doc, id) => doc.querySelector(`[data-testid="card-container"] a[href*="/rooms/${id}"]`).parentElement;

test('R5-169: Karten nach Passt-Wert sortiert, Nein-Karten ausgeblendet, beides abschaltbar', { skip }, async () => {
  const chrome = chromeMock({ settings: { sortCards: true, hideUnfit: true }, 'l:222': { id: '222', vote: -1 } });
  const { doc } = makePage({ body: searchBody().replace('<main>', '<main style="display:grid">'), chrome });
  await until(() => doc.querySelector('[data-staymatch-badge]'));
  const orders = DEFAULT.map(c => +cardOf(doc, c.id).style.order);
  assert.ok(orders.every(o => o < 0) && new Set(orders).size === 4, String(orders));
  assert.equal(cardOf(doc, '222').style.display, 'none');
  assert.equal(Math.max(...orders), +cardOf(doc, '222').style.order, 'ausgeschlossen steht hinten');
  await chrome.storage.local.set({ settings: {} });
  await until(() => cardOf(doc, '222').style.display === '');
  assert.equal(cardOf(doc, '222').style.order, '');
  assert.equal(cardOf(doc, '222').style.opacity, '0.45', 'ohne Ausblenden wird wieder abgedunkelt');
});

test('R5-170: Kurse fest, Budget wird in die Währung der Seite umgerechnet', { skip }, async () => {
  require('../extension/rank.js');
  const R = globalThis.StayMatchRank;
  assert.equal(R.convertCurrency(100, 'EUR', 'CHF'), 94);
  assert.equal(R.convertCurrency(94, 'CHF', '€'), 100);
  assert.equal(R.convertCurrency(100, '€', 'kr'), null, 'unbekannt: nicht raten');
  const { doc } = makePage({ body: searchBody().replace(/ €/g, ' CHF'), chrome: chromeMock({ quick: { budgetNight: 100, budgetCurrency: '€' } }) });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  assert.match(shadow(doc, 'sm-search').textContent, /Budget umgerechnet: 100 € ≈ 94 CHF/);
  assert.equal(shadow(doc, 'sm-search').querySelector('input[type="number"]').value, '94');
});
