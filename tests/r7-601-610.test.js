// R7-601 bis R7-610: Barrierefreiheit und Haustiere in der Erweiterung
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../extension/strings.js'); require('../extension/i18n.js');
require('../extension/core.js'); require('../extension/parse.js'); require('../extension/hints.js'); require('../extension/rank.js'); require('../extension/extras.js');
const X = globalThis.StayMatchExtras;

test('R7-601: Erdgeschoss-Wunsch verbindet Stockwerk und Aufzug', () => {
  const w = X.EXTRA_WISHES.groundFloor;
  const check = (desc, amen = 'WLAN') => w.check(X.roomExtras({ desc, amen }));
  for (const s of ['Wohnung im Erdgeschoss', 'Ground floor flat', 'Piso en planta baja']) assert.equal(check(s), true, s);
  assert.equal(check('Die Wohnung liegt im 3. Stock'), false);
  assert.equal(check('Die Wohnung liegt im 3. Stock', 'Aufzug\nWLAN'), true);
  assert.equal(check('Die Wohnung liegt im 3. Stock', ''), null, 'Ausstattung nicht gelesen');
  assert.equal(check('Schöne Wohnung'), null);
  assert.equal(check('Café im Erdgeschoss'), null);
  assert.deepEqual(X.wishesFromSentence('bitte Erdgeschoss').wishes, ['groundFloor']);
});

test('R7-602: Rollstuhl-Bewertungen zählen nur als Beleg, wenn nichts dagegen spricht', () => {
  const H = globalThis.StayMatchHints;
  const proof = s => H.reviewHintData(s).some(e => e.key === 'wheelchair');
  for (const s of ['Wir waren mit Rollstuhl da, alles gut.', 'Mit dem Rollator kein Problem.', 'With a wheelchair we had no problems.', 'Mit Rollstuhl kamen wir problemlos rein.']) assert.equal(proof(s), true, s);
  for (const s of ['Mit dem Rollstuhl nicht möglich.', 'Mit Rollator kommt man leider nicht rein.', 'Not accessible with a wheelchair.', 'With a wheelchair it was impossible.', 'Mit Rollstuhl sehr schwierig.']) assert.equal(proof(s), false, s);
});
