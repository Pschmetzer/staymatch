// IDEEN 121: „In Google Maps öffnen“ pro Viertel
const test = require('node:test');
const assert = require('node:assert/strict');
let dom = null;
try { dom = require('./helpers/app-dom.js'); require('jsdom'); } catch { dom = null; }

test('jede Viertel-Karte verlinkt Google Maps mit den Koordinaten des Viertels', { skip: !dom }, async () => {
  const w = dom.bootApp();
  const $ = id => w.document.getElementById(id);
  $('city').value = 'Barcelona';
  $('f').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await dom.until(() => w.document.querySelector('article.result'));
  const cards = [...w.document.querySelectorAll('article.result')];
  for (const c of cards) {
    const a = [...c.querySelectorAll('.actions a')].find(x => x.textContent.startsWith('Google Maps'));
    assert.ok(a, 'Link fehlt');
    assert.match(a.href, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=-?\d+\.\d{5}%2C-?\d+\.\d{5}$/);
    assert.match(a.getAttribute('aria-label'), /^In Google Maps öffnen: .+ \(neuer Tab\)$/);
    assert.equal(a.rel, 'noopener');
  }
  w.close();
});
