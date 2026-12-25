// R7-112: Bewertungshinweise werden als Kennung gespeichert, Sprache spielt nur bei der Anzeige eine Rolle.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/hints.js');
require('../extension/rank.js');
require('../extension/extras.js');
const I18n = require('../extension/i18n.js');
require('../extension/import.js');
const Imp = globalThis.StayMatchImport;
const H = globalThis.StayMatchHints, R = globalThis.StayMatchRank, X = globalThis.StayMatchExtras;
const inLang = (l, f) => { I18n.setLang(l); try { return f(); } finally { I18n.setLang('auto'); } };
const LOUD = { key: 'laut', positive: false, n: 2 };

test('gespeichert werden Kennung und Richtung, kein Anzeigetext', () => {
  assert.deepEqual(H.reviewHintData('Es war laut. Nachts auch laut. Nicht sauber.'), [LOUD, { key: 'sauber', positive: false, negated: true, n: 1 }]);
});
test('Anzeige folgt der Oberfläche, Erkennung nicht', () => {
  assert.equal(inLang('de', () => H.hintLabel(LOUD)), '⚠️ laut (2×)');
  assert.equal(inLang('en', () => H.hintLabel(LOUD)), '⚠️ noisy (2×)');
  for (const l of ['de', 'en']) inLang(l, () => {
    assert.equal(R.reviewConflicts([LOUD], ['quiet']).length, 1);
    assert.deepEqual(R.reviewConflicts([{ ...LOUD, positive: true }], ['quiet']), []);
    assert.equal(X.claimConflicts(['quiet'], [LOUD]).length, 1);
  });
});
test('früher gespeicherte Texte beider Sprachen werden erkannt', () => {
  for (const l of ['de', 'en']) for (const [id] of H.HINTS) for (const negated of [false, true]) {
    const shown = inLang(l, () => H.hintLabel({ key: id, positive: false, negated, n: 3 }));
    const back = H.readHint(shown);
    assert.equal(inLang(l, () => H.hintLabel(back)), shown);
    assert.ok(back.key, shown);
  }
  assert.equal(inLang('en', () => H.hintLabel('👍 nicht schmutzig')), '👍 not dirty');
  assert.equal(inLang('en', () => H.hintLabel('⚠️ Unbekanntes')), '⚠️ Unbekanntes');
});
test('Import behält beide Formen und verwirft Fremdes', () => {
  const { entries } = Imp.parseImport(JSON.stringify({ 'l:1': { id: '1', hints: [{ ...LOUD, evil: 'x' }, '⚠️ Treppen', 7, { key: 'x' }] } }));
  assert.deepEqual(entries[0].hints, [LOUD, '⚠️ Treppen']);
});
