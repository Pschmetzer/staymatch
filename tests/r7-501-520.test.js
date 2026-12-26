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
