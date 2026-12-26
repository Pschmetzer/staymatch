// R5-63: Ampel „Daten dünn“ je Viertel (Abzeichen) und je Stadt (Anteil)
const test = require('node:test'), assert = require('node:assert');
require('../web/scoring.js'); const SM = globalThis.StayMatch;
const mk = n => ({ counts: { food: n } });
test('thinShare zählt Viertel unter 30 Orten', () => {
  assert.strictEqual(SM.thinShare([]), 0);
  assert.strictEqual(SM.thinShare([mk(5), mk(100)]), 0.5);
  assert.strictEqual(SM.thinShare([mk(100), mk(100)]), 0);
});
