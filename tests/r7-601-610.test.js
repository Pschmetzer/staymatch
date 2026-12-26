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
