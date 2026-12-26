// [dc-task:0489996715] Liegen alle Top 3 über Budget, sagt das Panel das offen.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, DEFAULT, shadow, until, closeAll } = D;
test.after(closeAll);

// 4 Nächte: der Gesamtpreis der Karte durch 4 ist der Nachtpreis
const panelText = async (budgetNight, cards = DEFAULT, lang = 'de') => {
  const { doc } = makePage({ body: searchBody(cards), lang, chrome: chromeMock({ quick: budgetNight ? { budgetNight, budgetCurrency: '€' } : {} }) });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.item.hotel, .item'));
  return shadow(doc, 'sm-search').querySelector('.sm-overbudget')?.textContent || '';
};

test('nichts im Budget: der Satz steht im Panel', { skip }, async () => {
  assert.equal(await panelText(10), 'Auf dieser Seite nichts im Budget. Filter in Airbnb prüfen.');
});

test('ohne Budget oder mit passenden Treffern: kein Hinweis', { skip }, async () => {
  assert.equal(await panelText(null), '');
  assert.equal(await panelText(1000), '');
});

test('Englisch', { skip }, async () => {
  assert.equal(await panelText(10, DEFAULT, 'en'), 'Nothing within budget on this page. Check the filters in Airbnb.');
});

test('im Budget nur ein ungeeigneter Treffer weiter unten: nicht „nichts im Budget“ behaupten', { skip }, async () => {
  const dear = DEFAULT.slice(0, 3).map(c => ({ ...c, price: 440, beds: 5, bedrooms: 3 }));
  const cheap = { ...DEFAULT[3], price: 200, kind: 'Privatzimmer in Gràcia' }; // Privatzimmer für 4: ungeeignet, steht hinten
  assert.match(await panelText(100, [...dear, cheap]), /^Die Top-Treffer liegen über Budget\. Weitere Unterkünfte im Budget: 1\./);
});
