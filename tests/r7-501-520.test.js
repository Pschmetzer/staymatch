// R7-501 bis R7-520: Nachträge zum Backlog-Text (Rabatt mit Daten, Bayes-Sterne, Schlafplatz-Preis, Storno-Frist,
// gemischte Preisanzeige, Nachschau-Erinnerung, Sauberkeit, Saison-Bewertungen).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
require('../extension/reminders.js');
const { StayMatchParse: P } = globalThis;

test('R7-501: Last-Minute und Frühbucher erkennen, Inseratsname zählt nicht', () => {
  assert.equal(P.dealKind('Last-Minute-Rabatt'), 'lastMinute');
  assert.equal(P.dealKind('Early bird discount: 10% off'), 'earlyBird');
  assert.equal(P.dealKind('LAST_MINUTE_DISCOUNT', { badge: true }), 'lastMinute');
  assert.equal(P.dealKind('Frühbucher', { badge: true }), 'earlyBird');
  assert.equal(P.dealKind('Last Minute Loft'), null);
  assert.equal(P.dealKind('200 € pro Nacht'), null);
});

test('R7-503: Sternpreis rechnet mit Bayes-Sternen (wenige Bewertungen ziehen zur Mitte)', () => {
  const { StayMatchRank: R, StayMatchExtras: X } = globalThis;
  assert.ok(Math.abs(R.bayesStars(5, 20) - 4.8) < 1e-9);
  const list = Array.from({ length: 12 }, (_, i) => ({ rating: 4.4 + i * 0.05, reviewCount: 20, totalPrice: 100 + i * 5, isTotal: false, currency: '€' }));
  // Bayes halbiert bei 20 Bewertungen die Abstände: 0,1 Bayes-Sterne kosten 20 €, nicht 10 €
  assert.match(X.starPrice(list, {}), /etwa 20/);
});

test('R7-516: Storno-Abwägung nennt die Frist in Tagen vor der Anreise', () => {
  const X = globalThis.StayMatchExtras;
  const top = [{ id: 'a', currency: '€', rank: { score: 80, stay: 408 } }, { id: 'b', currency: '€', rank: { score: 78, stay: 400 } }];
  const known = new Map([['a', { cancellation: { kind: 'free', until: '5. Mai' } }], ['b', { cancellation: { kind: 'strict' } }]]);
  assert.match(X.cancelTradeoff(top, known, '2027-05-10'), /8 € mehr .* bis 5 Tage vor der Anreise/);
  assert.match(X.cancelTradeoff(top, known), /bis 5\. Mai$/);
});
