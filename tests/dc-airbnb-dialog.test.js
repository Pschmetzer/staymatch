// dc-task:0852975048: Solange ein Airbnb-Dialog (Kalender, Fotogalerie) offen ist, weicht das Panel (jsdom, synthetische Seite).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

const open = async body => {
  const page = makePage({ body, chrome: chromeMock() });
  await until(() => shadow(page.doc, 'sm-search')?.querySelector('.box .item'));
  return page;
};

test('Panel weicht einem offenen Dialog und kommt danach zurück', { skip }, async () => {
  const { doc } = await open(searchBody());
  const host = doc.getElementById('sm-search');
  const dlg = doc.createElement('div');
  dlg.setAttribute('role', 'dialog');
  dlg.setAttribute('aria-modal', 'true');
  doc.body.appendChild(dlg);
  await until(() => host.hasAttribute('data-sm-yield'));
  dlg.remove();
  await until(() => !host.hasAttribute('data-sm-yield'));
});

test('Ein nicht-modaler Hinweis (z. B. Cookie-Leiste) und versteckte Dialoge lassen das Panel stehen', { skip }, async () => {
  const { doc } = await open(searchBody() + '<div role="dialog">Cookies</div><div aria-hidden="true"><div aria-modal="true">zu</div></div>');
  assert.equal(doc.getElementById('sm-search').hasAttribute('data-sm-yield'), false);
});
