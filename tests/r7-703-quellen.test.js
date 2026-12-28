// R7-703: Quellen-Symbol je Grund (rank.src aus scoreListing, Symbol vor jeder Zeile im Panel).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/core.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

test('scoreListing nennt je Zeile die Quelle; ohne Eintrag ist es die Suchseite', () => {
  const l = { id: '1', title: 'Loft', rating: 4.9, reviewCount: 100, lat: 41.4, lon: 2.16, totalPrice: 400, isTotal: true, currency: '€' };
  const ctx = { areas: [{ name: 'Gràcia', total: 80, lat: 41.4, lon: 2.16 }], seen: new Set(['1']), disliked: new Set(['1']), nights: 4 };
  const r = R.scoreListing(l, ctx);
  const kind = list => list.map(x => r.src[x] || 'search');
  assert.ok(kind(r.why).includes('finder'), 'Viertel kommt aus dem Viertel-Finder');
  assert.ok(kind(r.warn).includes('note'), '👎 ist deine Stimme');
  assert.ok(kind(r.info).includes('room'), '„schon angesehen“ kommt von der Unterkunftsseite');
  assert.ok(r.why.some(x => !r.src[x]), 'Sterne und Preis stammen von der Suchseite');
});

test('Panel: jede Zeile der Karten hat ein benanntes Quellen-Symbol, der Satz bleibt unverändert', { skip }, async () => {
  const { doc } = D.makePage({ body: D.searchBody() });
  await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('.item li'), 3000);
  const items = [...D.shadow(doc, 'sm-search').querySelectorAll('.item.hotel li')];
  assert.ok(items.length);
  for (const li of items) {
    const icon = li.querySelector('.src');
    assert.ok(icon && /^Quelle: /.test(icon.getAttribute('aria-label')), li.textContent);
    assert.equal(icon.textContent, '');
  }
});
