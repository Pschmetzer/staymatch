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

test('R7-538: Kritik-Quote steht direkt unter den Sternen', async t => {
  const D = require('./helpers/dom.js');
  t.after(D.closeAll);
  if (!D.JSDOM) return t.skip('jsdom fehlt');
  const review = s => `<div data-review-id="r">${s}</div>`;
  const body = `<script type="application/ld+json">{"name":"Testwohnung","aggregateRating":{"ratingValue":4.8,"ratingCount":50}}</script>
    <section data-section-id="REVIEWS_DEFAULT">${['Es war schmutzig.', 'Sehr sauber.', 'Tolle Lage.', 'Gern wieder, sehr ruhig.', 'Alles gut hier.'].map(review).join('')}</section>`;
  const { doc } = D.makePage({ url: 'https://www.airbnb.de/rooms/111', body, chrome: D.chromeMock({}) });
  const text = () => D.shadow(doc, 'sm-room')?.textContent || '';
  await D.until(() => text().includes('kritisch'));
  assert.match(text(), /⭐ 4\.8 \(50\)\s*1 von 5 gelesenen Bewertungen kritisch/);
});

test('R7-540: Plakette weg wird beim Speichern gemerkt und wieder gelöscht', async t => {
  const D = require('./helpers/dom.js');
  t.after(D.closeAll);
  if (!D.JSDOM) return t.skip('jsdom fehlt');
  const chrome = D.chromeMock({ 'l:9': { id: '9', visits: 1, badges: ['Gäste-Favorit'], hostInfo: { superhost: true }, roomBadges: { superhost: true, favorite: true } } });
  const { w } = D.makePage({ url: 'https://www.airbnb.de/rooms/111', body: '<p></p>', chrome });
  const save = patch => w.StayMatchContent.saveListing('9', patch);
  const a = await save({ roomBadges: { superhost: false, favorite: null } });
  assert.deepEqual([...a.badgeLost.names], ['Superhost']); // nicht lesbar ≠ weg
  const b = await save({ roomBadges: { superhost: false, favorite: false } });
  assert.deepEqual([...b.badgeLost.names], ['Superhost', 'Gäste-Favorit']);
  assert.equal(b.badgeLost.at, a.badgeLost.at);
  const c = await save({ roomBadges: { superhost: true, favorite: true } });
  assert.equal(c.badgeLost, undefined);
});
