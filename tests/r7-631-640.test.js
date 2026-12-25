// R7-631 bis R7-640: Ruhe, Verdunkelung, Saison und Lage.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const { StayMatchRank: R, StayMatchExtras: X, StayMatchHints: H } = globalThis;

test('R7-631 Ruhe-Indizien: Plus aus der Beschreibung, „Ohrstöpsel“ widerspricht „ruhig“', () => {
  const x = X.roomExtras({ desc: 'Das Schlafzimmer geht zum Hof. Schallisolierte Fenster.' });
  assert.deepEqual(x.quiet, ['yard', 'windows']);
  assert.ok(X.roomNotes(x).plus.some(p => /Ruhe-Indizien.*Hof.*Schallschutz/.test(p)));
  assert.deepEqual(X.roomExtras({ desc: 'The bedroom faces the courtyard.' }).quiet, ['yard']);
  assert.deepEqual(X.roomExtras({ desc: 'Keine schallisolierten Fenster. Zentrale Lage.' }).quiet, []);
  assert.equal(R.reviewConflicts(H.reviewHintData('Ohrstöpsel waren nötig.'), ['quiet']).length, 1);
  assert.deepEqual(R.reviewConflicts(H.reviewHintData('Keine Ohrstöpsel nötig.'), ['quiet']), []);
});
