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
