// R7-701: Glossar an Ort und Stelle (shared/glossary.js, Panel auf der Suchseite).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const G = require('../shared/glossary.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

test('Glossar: vier Begriffe in beiden Sprachen, unbekannter Schlüssel leer', () => {
  assert.deepEqual(G.keys, ['bayes', 'favorite', 'proHost', 'fairness']);
  for (const k of G.keys) for (const lang of ['de', 'en']) { const e = G.entry(k, lang); assert.ok(e.term && e.text.length > 20, `${k}/${lang}`); }
  assert.equal(G.entry('toString', 'de'), null);
  assert.equal(G.tip('nix', 'de'), '');
});

test('Panel: Glossar aufklappbar, Tooltips an Sternen und Gäste-Favorit', { skip }, async () => {
  const { doc } = D.makePage({ body: D.searchBody() });
  await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('.glossary'), 3000);
  const root = D.shadow(doc, 'sm-search');
  assert.equal(root.querySelectorAll('.glossary dt').length, 4);
  assert.match(root.querySelector('.glossary').closest('details').querySelector('summary').textContent, /Begriffe/);
  assert.match(root.querySelector('.stars').title, /^Bayes-Sterne: /);
  assert.ok([...root.querySelectorAll('.trust')].some(e => /^Gäste-Favorit: /.test(e.title)));
});
