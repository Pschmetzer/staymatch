// Backlog R6-102 bis R6-111 (Parser). DOM-Tests auf selbst gebauten Seiten, nicht auf echtem Airbnb.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/core.js');
const P = (require('../extension/parse.js'), globalThis.StayMatchParse);
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, shadow, until, statePage, cardHtml } = D;
test.after(D.closeAll);

test('R6-103: leere Suche zeigt einen Hinweis ohne „Fehler melden“', { skip }, async () => {
  const chrome = chromeMock();
  const { doc } = makePage({ body: statePage([]) + '<main></main>', chrome });
  const box = await until(() => shadow(doc, 'sm-error')?.querySelector('.box'));
  assert.match(box.textContent, /Deine Suche hat keine Treffer/);
  assert.equal(box.querySelector('a.btn'), null);
  assert.doesNotMatch(box.textContent, /nicht verstanden|Fehler melden/);
  assert.equal(chrome.data.pageStatus.empty, true);
});

test('R6-103: keine Daten oder Links zu Unterkünften bleiben ein Fehler', { skip }, async () => {
  for (const body of ['<main></main>', statePage([]) + '<main><a href="/rooms/123">A</a></main>']) {
    const { doc } = makePage({ body, chrome: chromeMock() });
    const box = await until(() => shadow(doc, 'sm-error')?.querySelector('.box'));
    assert.match(box.textContent, /nicht \(mehr\)|Ich verstehe diese Seite nicht/);
  }
});
