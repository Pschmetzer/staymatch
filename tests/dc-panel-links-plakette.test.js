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

const badgesOf = doc => until(() => { const b = [...doc.querySelectorAll('[data-staymatch-badge]')]; return b.length >= 4 && b; });
const whyOf = (w, b) => { const host = b.parentElement.querySelector('[data-staymatch-why]'); return host && w.__STAYMATCH_TEST__.whyRoot(host); };

test('707: Klick und Enter klappen die Begründung an der Karte auf, Escape und zweiter Klick schließen', { skip }, async () => {
  const { doc, w } = makePage({ body: searchBody() });
  const [a, b] = await badgesOf(doc);
  assert.equal(a.getAttribute('aria-expanded'), 'false');
  a.click();
  const root = whyOf(w, a);
  assert.match(root.textContent, /Warum diese Wertung/);
  assert.ok(root.querySelectorAll('li').length, 'Gründe fehlen');
  assert.equal(a.getAttribute('aria-expanded'), 'true');
  assert.equal(a.children.length, 0, 'Plakette selbst bleibt reiner Text');
  root.querySelector('.why').onkeydown(new w.KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  assert.equal(whyOf(w, a), null);
  b.onkeydown(new w.KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
  assert.ok(whyOf(w, b));
  b.click();
  assert.equal(whyOf(w, b), null);
});

test('708: die Top 3 tragen #1 bis #3 auf der Plakette, die anderen nicht; im Screenshot-Modus keine', { skip }, async () => {
  const { doc } = makePage({ body: searchBody() });
  const all = await badgesOf(doc);
  assert.deepEqual(all.map(b => b.textContent.match(/^#(\d) /)?.[1]).filter(Boolean).sort(), ['1', '2', '3']);
  for (const b of all) assert.equal(!!b.dataset.top, /^#/.test(b.textContent));
  assert.match(all.find(b => b.dataset.top === '1').getAttribute('aria-label'), /^Platz 1\. /);
  const shot = makePage({ body: searchBody(), chrome: chromeMock({ settings: { scoreOnly: true } }) });
  for (const b of await badgesOf(shot.doc)) assert.match(b.textContent, /^\d+$/);
});

test('709: Wert und Wort im Panel tragen dieselbe Farbe wie die Plakette der Unterkunft', { skip }, async () => {
  const { doc } = makePage({ body: searchBody() });
  const box = await panelOf(doc);
  const all = await badgesOf(doc);
  for (const item of box.querySelectorAll('.item.hotel')) {
    const id = item.querySelector('a.name').getAttribute('href').match(/rooms\/(\d+)/)[1];
    const badge = all.find(b => b.parentElement.querySelector(`a[href*="/rooms/${id}"]`));
    assert.ok(badge.style.background);
    assert.equal(item.querySelector('.score').style.background, badge.style.background);
    assert.equal(item.querySelector('.level').style.background, badge.style.background);
  }
});
