// Backlog R7-521 bis R7-540: Bewertungs-Signale und Plakette
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/i18n.js');
require('../extension/strings.js');
require('../extension/rank.js');
require('../extension/hints.js');
const H = globalThis.StayMatchHints;

test('R7-521: je Bewertung ein Gast, Antwort des Gastgebers zählt nicht', () => {
  const texts = [
    'Wir sind zum dritten Mal hier. Wir kommen gerne wieder.',
    'Will definitely come back.',
    'Stayed here before, great.',
    'Alles gut.\nAntwort des Gastgebers: Ihr könnt gern wiederkommen!',
  ];
  const data = H.reviewHintData(texts.join('\n'), texts);
  const back = data.find(e => e.key === 'returning');
  assert.equal(back.n, 3);
  assert.equal(H.hintLabel(back), '👍 3 Gäste kamen wieder');
  assert.equal(H.hintLabel({ ...back, n: 1 }), '👍 1 Gast kam wieder');
  assert.ok(!H.reviewHintData(texts[3], [texts[3]]).some(e => e.key === 'returning'));
});

test('R7-534: Renovierung schwächt nur ältere Warnungen ab', () => {
  const now = Date.UTC(2026, 11, 1);
  const old = 'März 2025\nDie Matratze war durchgelegen und es roch muffig.';
  const fresh = 'Oktober 2026\nAlles neu renoviert, sehr schön.';
  assert.deepEqual(H.renovationOutdated([fresh, old], now).sort(), ['Geruch/Feuchtigkeit', 'Matratze schlecht']);
  assert.deepEqual(H.renovationOutdated(['Oktober 2026\nEs gibt neue Matratzen.', old], now), ['Matratze schlecht']);
  // neuere Klage, fehlendes Datum, „bräuchte Renovierung“ und Verneinung heben nichts auf
  assert.deepEqual(H.renovationOutdated([fresh, old, 'November 2026\nDie Matratze war durchgelegen.'], now), ['Geruch/Feuchtigkeit']);
  assert.deepEqual(H.renovationOutdated([fresh, 'Die Matratze war durchgelegen.'], now), []);
  assert.deepEqual(H.renovationOutdated(['Oktober 2026\nRenovierungsbedürftig.', old], now), []);
  assert.deepEqual(H.renovationOutdated(['Oktober 2026\nKeine neuen Matratzen.', old], now), []);
});

test('R7-535: eigene Gruppe für den Vergleich mit dem Gästemix', () => {
  assert.equal(H.ownGroup({ people: 6 }).kind, 'Freunde');
  assert.equal(H.ownGroup({ people: 2 }).kind, 'Paare');
  assert.equal(H.ownGroup({ people: 4, children: 2 }).kind, 'Familien');
  assert.equal(H.ownGroup({ people: 3, types: ['family', 'family', 'chill'] }).kind, 'Familien');
  assert.equal(H.ownGroup({ people: 1 }), null);
});
