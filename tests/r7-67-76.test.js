// R7-75 und R7-76: Fokus nach dem Kopier-Rückfall, fehlendes Seiten-Modul. Synthetische Seiten, kein echtes Airbnb.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, searchBody, shadow, until, CONTENT_SCRIPTS } = D;
test.after(D.closeAll);

test('R7-75: Kopier-Rückfall gibt den Fokus an den Knopf im Panel zurück', { skip }, async () => {
  const { w, doc } = makePage({ body: searchBody() });
  const button = await until(() => shadow(doc, 'sm-search')?.querySelector('[data-key="toggle"]'));
  button.focus();
  w.navigator.clipboard = undefined; // Seite sperrt die Schnittstelle
  // wie im Browser: das Hilfs-Textfeld nimmt beim Markieren den Fokus
  doc.execCommand = () => { shadow(doc, 'sm-clip').querySelector('textarea').focus(); return true; };
  assert.equal(await w.StayMatchContent.copyText('Text'), true);
  assert.equal(shadow(doc, 'sm-search').activeElement, button);
  assert.equal(doc.getElementById('sm-clip'), null);
});
