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

test('R7-536: Dichte und Lücke nur, wenn alle Bewertungen datiert gelesen sind', () => {
  const now = Date.UTC(2026, 11, 1);
  const texts = ['Januar 2025\nGut.', 'Februar 2025\nGut.', 'März 2025\nGut.', 'Oktober 2026\nGut.', 'November 2026\nGut.'];
  const d = H.reviewDensity(texts, 5, now);
  assert.equal(d.gap, 19);
  assert.equal(d.perMonth, 0.2);
  assert.equal(H.reviewDensity(texts, 80, now), null); // nur eine Auswahl gelesen
  assert.equal(H.reviewDensity([...texts.slice(1), 'Gut.'], 5, now), null);
  assert.equal(H.reviewDensity([...texts.slice(1), 'Anna\nvor 2 Jahren\nGut.'], 5, now), null);
});

test('R7-537: kurze einsprachige Texte verstärken den Verdacht, allein lösen sie keinen aus', () => {
  const R = globalThis.StayMatchRank;
  const texts = Array.from({ length: 8 }, (_, i) => `Sehr gut und wir waren froh ${i}`);
  const dup = R.reviewDupStats(texts);
  assert.equal(dup.mono, true);
  assert.equal(R.fakeReviewHint({ rating: 4.7, reviewCount: 40, reviewDup: dup }), null);
  assert.match(R.fakeReviewHint({ rating: 5, reviewCount: 7, reviewDup: dup }), /noch wenig aussagekräftig\. Dazu kommt/);
  assert.ok(!R.reviewDupStats([...texts.slice(1), 'The stay was very nice and we loved it']).mono);
});
