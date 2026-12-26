// R7-524 bis R7-533: Bewertungs-Analyse. Synthetische Texte (keine Airbnb-Kopien).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/rank.js');
require('../extension/hints.js');
const { StayMatchHints: H, StayMatchRank: R } = globalThis;

test('R7-524 Stichwort-Trend sortiert nach dem Datum der Bewertung, auch bei Relevanz-Reihenfolge', () => {
  const neu = Array.from({ length: 10 }, () => 'Anna\nvor 2 Wochen\nAlles okay.');
  const alt = Array.from({ length: 10 }, () => 'Ben\nMärz 2021\nSehr sauber und sehr ruhig.');
  const mixed = neu.flatMap((x, i) => [alt[i], x]);
  assert.equal(H.keywordTrend(mixed), '„sauber“ früher oft gelobt, zuletzt selten · „ruhig“ früher oft gelobt, zuletzt selten');
  assert.equal(H.keywordTrend([...neu, ...alt.map(x => x.replace('März 2021', ''))]), null, 'ohne Datum keine Aussage');
  assert.equal(H.keywordTrend(Array(20).fill('Cleo\nMai 2025\nSehr sauber.')), null);
});

test('R7-524 Datum aus dem Bewertungskopf', () => {
  const now = Date.UTC(2026, 5, 15);
  assert.equal(H.reviewDate('Anna\nMärz 2025\nvor 2 Jahren waren wir schon da', now), Date.UTC(2025, 2, 1));
  assert.equal(H.reviewDate('Ben\n3 weeks ago\nIn May 2020 …', now), now - 21 * 864e5);
  assert.equal(H.reviewDate('Cleo\nOctober 2024', now), Date.UTC(2024, 9, 1));
  assert.equal(H.reviewDate('Ohne Datum', now), null);
});

test('R7-526 Höflichkeits-Bewertung: 5 Sterne mit Mängeln, ohne die Antwort des Gastgebers', () => {
  const five = t => `Anna\nBewertung: 5 Sterne,\n·\nMai 2026\n${t}`;
  const good = Array.from({ length: 4 }, () => five('Alles gut.'));
  assert.deepEqual(H.politeReviews([...good, five('Leider schmutzig.'), 'Rating, 3 stars\nDirty.']), { polite: 1, five: 5 });
  assert.equal(H.politeReviews([...good, five('Alles gut.\nAntwort von Gastgeber: Es war nie schmutzig.')]), null);
});

test('Datumszeile „Mai 2026“ verneint die folgende Textzeile nicht', () => {
  assert.deepEqual(H.reviewHints('Anna\nMai 2026\nSchmutzig war es.'), ['⚠️ schmutzig']);
});

test('R7-528 Bett-Qualität: Matratze und Schlafsofa, Verneinung hebt auf', () => {
  for (const s of ['Matratze durchgelegen.', 'Das Schlafsofa ist hart.', 'Das Schlafsofa war sehr hart.', 'Die Matratzen waren viel zu weich.', 'The sofa bed was hard.', 'The mattresses were too soft.', 'The mattress was very lumpy.'])
    assert.deepEqual(H.reviewHintData(s).filter(e => e.key === 'Matratze schlecht').map(e => e.positive), [false], s);
  for (const s of ['Die Matratze war nicht durchgelegen.', 'Die Matratze war überhaupt nicht hart.', 'The mattress was not hard.', 'The mattress was soft and comfy.'])
    assert.ok(!H.reviewHintData(s).some(e => e.key === 'Matratze schlecht'), s);
});

test('R7-529 Warmwasser und Dusche', () => {
  for (const s of ['Es gab kein warmes Wasser.', 'Der Boiler ist zu klein.', 'Der Boiler war viel zu klein für sechs.', 'Kaum Wasserdruck.', 'Der Wasserdruck war schwach.'])
    assert.deepEqual(H.reviewHints(s), ['⚠️ Warmwasser'], s);
  assert.deepEqual(H.reviewHints('Der Wasserdruck war super.'), []);
});

test('R7-530 Geruch und Feuchtigkeit wiegt schwer: vorn in der Liste und gegen den Wunsch „sauber“', () => {
  const hints = H.reviewHintData('Es war laut. Sehr laut. Schimmel im Bad.');
  assert.deepEqual(hints.map(e => e.key), ['Geruch/Feuchtigkeit', 'laut']);
  assert.equal(R.reviewConflicts(hints, ['clean']).length, 1);
  assert.deepEqual(R.reviewConflicts(H.reviewHintData('Kein Schimmel.'), ['clean']), []);
  assert.deepEqual(H.reviewHints('Feuchttücher und Feuchtigkeitscreme lagen bereit.'), []);
});

test('R7-532 Lärm-Zeitfenster auch ohne „Uhr“', () => {
  assert.equal(H.noiseTimes(['Um 6 Müllabfuhr, laut.']), 'meist morgens');
  assert.equal(H.noiseTimes(['Ab 2 laut.']), 'meist nachts');
  assert.equal(H.noiseTimes(['Laut war es ab 23:30.']), 'meist nachts');
  assert.equal(H.noiseTimes(['Laut war es nur um 2 Ecken.', 'Ab 2 Personen laut.', 'Es wurde um 3.5 Grad laut.']), null);
});
