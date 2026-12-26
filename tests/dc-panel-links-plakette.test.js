// Backlog 706–713, 724, 725 (Deploy Center): Panel, Plaketten und Unterkunftsseite, auf der synthetischen Seite (jsdom).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);
const { makePage, chromeMock, searchBody, shadow, until } = D;
const panelOf = doc => until(() => shadow(doc, 'sm-search')?.querySelector('.box .item a.name') && shadow(doc, 'sm-search').querySelector('.box'));
const clickTarget = (w, a) => { a.addEventListener('click', e => e.preventDefault()); a.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); return a.target; };

test('706: ohne Einstellung öffnen Links neu, mit ihr Airbnb-Links im gleichen Tab', { skip }, async () => {
  for (const [settings, want] of [[undefined, '_blank'], [{ sameTab: true }, '_self']]) {
    const { doc, w } = makePage({ body: searchBody(), chrome: chromeMock(settings ? { settings } : {}) });
    const box = await panelOf(doc);
    assert.equal(clickTarget(w, box.querySelector('.item a.name')), want);
    // Links, die Airbnb verlassen, öffnen immer neu
    const out = [...box.querySelectorAll('a')].find(a => !a.href.startsWith(w.location.origin));
    assert.equal(clickTarget(w, out), '_blank');
  }
});

test('706: Alt+Shift+1 öffnet im gewählten Tab', { skip }, async () => {
  const { doc, w, api } = makePage({ body: searchBody(), chrome: chromeMock({ settings: { sameTab: true } }) });
  await panelOf(doc);
  let got; w.open = (url, target) => { got = target; };
  api.onKey(new w.KeyboardEvent('keydown', { code: 'Digit1', altKey: true, shiftKey: true }));
  assert.equal(got, '_self');
});
