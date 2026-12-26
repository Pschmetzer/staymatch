// Klick auf den Namen in den Top 3 zeigt die Karte auf der Seite statt einen Tab zu öffnen (dc-task:2133096942)
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom fehlt';
test.after(D.closeAll);

test('Klick auf den Namen scrollt zur Karte; mit Strg oder ohne Karte bleibt der Link', { skip }, async () => {
  const { doc, w } = D.makePage({ body: D.searchBody() });
  const scrolled = [];
  w.HTMLElement.prototype.scrollIntoView = function () { scrolled.push(this); };
  const name = await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('.item.hotel a.name'), 3000);
  const id = name.getAttribute('href').match(/\/rooms\/(\d+)/)[1];
  const card = doc.querySelector(`[data-testid="card-container"] a[href^="/rooms/${id}"]`).closest('[data-testid="card-container"]');
  const click = (init = {}) => { const e = new w.MouseEvent('click', { bubbles: true, cancelable: true, ...init }); name.dispatchEvent(e); return e; };

  assert.equal(click().defaultPrevented, true);
  assert.equal(scrolled.at(-1), card);
  assert.ok(card.style.boxShadow, 'Karte hervorgehoben');

  scrolled.length = 0;
  assert.equal(click({ ctrlKey: true }).defaultPrevented, false);
  assert.equal(scrolled.length, 0);

  card.remove(); // Unterkunft von einer anderen Ergebnisseite
  assert.equal(click().defaultPrevented, false);
});
