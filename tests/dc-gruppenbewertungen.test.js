// Backlog IDEEN 411: Stichworte nur aus Bewertungen von Gruppen oder Freunden.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js'); require('../extension/i18n.js'); require('../extension/strings.js'); require('../extension/hints.js');
const H = globalThis.StayMatchHints;
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

test('erkennt Gruppen in mehreren Sprachen, nicht „friendly“ oder „Freunden empfehlen“', () => {
  for (const x of ['Wir waren mit Freunden da.', 'Zu fünft war es super.', 'We stayed with friends.', 'Great for our group.', 'Séjour entre amis.', 'Fui con amigos.'])
    assert.equal(H.groupReviews([x]).length, 1, x);
  for (const x of ['Very friendly host.', 'Würde ich Freunden empfehlen.', 'Mit meinem Partner dort.', 'Zu achtsam formuliert.'])
    assert.equal(H.groupReviews([x]).length, 0, x);
});

test('Stichworte nur aus den Gruppen-Bewertungen', () => {
  const g = H.groupKeywords(['Wir waren mit Freunden da. Nachts sehr laut.', 'Als Paar: schmutzig.']);
  assert.equal(g.n, 1);
  const text = g.hints.map(H.hintLabel).join(' ');
  assert.match(text, /laut/);
  assert.doesNotMatch(text, /schmutzig/);
  assert.deepEqual(H.groupKeywords(['Alles gut.']), { n: 0, hints: [] });
});

test('Unterkunftsseite zeigt die Zeile', { skip }, async () => {
  const review = x => `<div data-review-id="${x.length}">${x}</div>`;
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242?adults=4', body: '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>'
    + review('Wir waren mit Freunden da. Nachts sehr laut.') + review('Als Paar fanden wir es schmutzig und klein.') });
  assert.ok(await D.until(() => D.shadow(p.doc, 'sm-room')?.querySelector('.box')));
  assert.match(D.shadow(p.doc, 'sm-room').querySelector('.box').textContent, /Aus 1 Bewertung von Gruppen oder Freunden: ⚠️ Warnung: laut(?! · ⚠️ Warnung: schmutzig)/);
});
