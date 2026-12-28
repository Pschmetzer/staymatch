// Backlog 188 und 189: Nennungen je Bewertung zählen (ohne KI) und neuere Bewertungen stärker gewichten.
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());
require('../extension/i18n.js');
require('../extension/strings.js');
require('../extension/hints.js');
const H = globalThis.StayMatchHints;
const NOW = Date.UTC(2026, 11, 1);
const data = texts => H.reviewHintData(texts.join('\n'), texts, NOW);

test('Neuere Klagen stehen vor älteren, häufigeren', () => {
  const out = data(['Januar 2022\nSehr laut.', 'Februar 2022\nWar laut.', 'März 2022\nLaut!', 'November 2026\nAlles schmutzig.']);
  assert.deepEqual(out.map(e => [e.key, e.n, !!e.old]), [['schmutzig', 1, false], ['laut', 3, true]]);
});

test('Nur alte Klagen warnen nicht mehr, bleiben aber sichtbar; ohne Datum oder mit neuer Nennung schon', () => {
  const old = data(['Mai 2022\nSehr laut.']);
  assert.deepEqual(H.warnings(old), []);
  assert.match(H.hintLabel(old[0]), /laut · nur ältere Bewertungen/);
  assert.equal(H.warnings(data(['Sehr laut.'])).length, 1);
  assert.equal(H.warnings(data(['Mai 2022\nSehr laut.', 'vor 2 Wochen\nLaut.'])).length, 1);
});

test('Nennungen zählen Bewertungen, nicht Sätze; einzelne fallen weg', () => {
  const out = H.reviewMentions(['Laut. Nachts auch laut.', 'Zu laut.', 'Schmutzig.', 'Alles gut.']);
  assert.deepEqual(out.map(e => [e.key, e.mentions]), [['laut', 2]]);
});

test('Unterkunftsseite zeigt die Nennungen', { skip }, async () => {
  const reviews = ['Sehr laut in der Nacht.', 'Leider war es laut.', 'Schöne Wohnung, gerne wieder.'].map((x, i) => `<div data-review-id="${i}">${x}</div>`).join('');
  const { doc } = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', body: '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>' + reviews });
  const text = () => D.shadow(doc, 'sm-room')?.querySelector('.box')?.textContent || '';
  assert.ok(await D.until(() => /Von 3 gelesenen Bewertungen erwähnen: 2 „laut“/.test(text())), text());
});
