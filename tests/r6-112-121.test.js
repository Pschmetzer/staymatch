// R6-112 bis R6-121: Parser (Betrugs-Stufe, Hinweise) und Geschmacksprofil
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
require('../extension/hints.js');
require('../extension/rank.js');
const D = require('./helpers/dom.js');
const R = globalThis.StayMatchRank, H = globalThis.StayMatchHints;
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, shadow, until } = D;
test.after(D.closeAll);

const ROOM_URL = 'https://www.airbnb.de/rooms/12345?checkin=2026-05-01&checkout=2026-05-05';
const room = desc => `<main><h1>Wohnung</h1><div data-section-id="DESCRIPTION_DEFAULT">${desc}</div></main>`;

for (const [desc, strong] of [['Fragen gern per WhatsApp.', false], ['Zahlung bitte per Western Union.', true]]) {
  test(`R6-112: ${strong ? 'starkes Signal als Warnung' : 'WhatsApp allein nur leiser Hinweis'}`, { skip }, async () => {
    const { doc } = makePage({ body: room(desc), url: ROOM_URL, chrome: chromeMock() });
    const box = await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
    assert.equal(!!box.querySelector('.err[role="alert"]'), strong);
    assert.equal(/meist harmlos/.test(box.textContent), !strong);
  });
}

test('R6-113: Niederländisch, Service und Frühstück', () => {
  const has = (text, hint) => assert.ok(H.reviewHints(text).includes(hint), `${text} → ${H.reviewHints(text).join(', ')}`);
  has('Anders dan op de foto\'s.', '⚠️ anders als im Inserat');
  has('Het appartement was erg donker.', '⚠️ dunkel');
  has('Das Personal war sehr freundlich.', '👍 guter Service');
  has('Le personnel très accueillant.', '👍 guter Service');
  has('The staff were not friendly.', '⚠️ Service nicht gut');
  has('Heerlijk ontbijt.', '👍 gutes Frühstück');
  has('El desayuno estaba muy rico.', '👍 gutes Frühstück');
  assert.deepEqual(H.reviewHints('Personal note: we arrived late. Kein Frühstück.'), []);
});

test('R6-114: Luxus-Hinweise aus Bewertungen', () => {
  const has = (text, hint) => assert.ok(H.reviewHints(text).includes(hint), `${text} → ${H.reviewHints(text).join(', ')}`);
  has('Toller Concierge!', '👍 guter Concierge');
  has('Stunning views from the balcony.', '👍 schöne Aussicht');
  has('Man hat viel Privatsphäre.', '👍 viel Privatsphäre');
  has('Es gab keine Privatsphäre.', '⚠️ wenig Privatsphäre');
  has('La piscine était superbe.', '👍 schöner Pool');
  has('Der Pool war leider geschlossen.', '⚠️ Pool kalt oder geschlossen');
  has('The pool was too cold.', '⚠️ Pool kalt oder geschlossen');
  has('Die Fotos sehen besser aus als die Wirklichkeit.', '⚠️ anders als im Inserat');
  assert.deepEqual(H.reviewHints('Der Concierge hat den Schlüssel. Es gibt einen Pool.'), []);
});

test('R6-115: Verneinung nach dem Treffer', () => {
  for (const t of ['Lärm: kein Problem.', 'Der Lärm war überhaupt kein Problem', 'Noise was not an issue.']) assert.deepEqual(H.reviewHints(t), [], t);
  assert.deepEqual(H.reviewHints('Laut war es nicht.'), ['👍 ruhig']);
  assert.deepEqual(H.reviewHints('Sauber war es nicht.'), ['⚠️ nicht sauber']);
  assert.deepEqual(H.reviewHints('Lage war ok, aber nicht laut.'), ['👍 ruhig']);
  assert.deepEqual(H.reviewHints('Die Straße war laut, das WLAN war kein Problem.'), ['⚠️ laut']);
  assert.deepEqual(H.reviewHints('Lärm war kein Problem mit Ohrstöpseln.'), ['⚠️ laut']);
});

const L = o => ({ id: 'x', kind: 'Wohnung in Gràcia', currency: '€', isTotal: false, totalPrice: 100, locality: 'Gràcia', ...o });
const V = (vote, o) => ({ vote, pricePerNight: 100, currency: '€', ...o });

test('R6-119: 👎-Viertel, -Preisband und -Art ziehen ab', () => {
  const liked = V(1, { locality: 'Gràcia', kind: 'Wohnung' });
  const taste = R.buildTaste([liked, V(-1, { locality: 'Raval', kind: 'Privatzimmer', pricePerNight: 300 })]);
  const base = R.tasteScore(L({ locality: 'Born' }), taste);
  assert.ok(Math.abs(base - R.tasteScore(L({ locality: 'Raval' }), taste) - 0.2) < 1e-9);
  assert.ok(Math.abs(base - R.tasteScore(L({ locality: 'Born', totalPrice: 300 }), taste) - 0.4) < 1e-9, 'Preisband −0,1 und außerhalb des gemochten Preises −0,3');
  assert.ok(Math.abs(base - R.tasteScore(L({ locality: 'Born', kind: 'Privatzimmer' }), taste) - 0.3) < 1e-9, '👎-Art −0,1, dazu seit R6-120 Zimmer statt Wohnung −0,2');
  // Auch Gemochtes zählt nicht als Abneigung
  const same = R.buildTaste([liked, V(-1, { locality: 'gràcia', kind: 'Wohnung' })]);
  assert.deepEqual([same.dislikedLocalities, same.dislikedKinds], [[], []]);
  assert.equal(R.tasteScore(L(), same), R.tasteScore(L(), R.buildTaste([liked])));
});

test('R6-119: Unterkunftsseite merkt sich die Art', { skip }, async () => {
  const chrome = chromeMock();
  const { doc } = makePage({ body: '<meta property="og:title" content="Loft in Gràcia · ★4,9"><script type="application/ld+json">{"aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>' + room('Schön.'), url: ROOM_URL, chrome });
  await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
  assert.equal(chrome.data['l:12345'].kind, 'Loft in Gràcia');
});

test('R6-120: Geschmack kennt Art und Luxus', () => {
  const taste = R.buildTaste([V(1, { kind: 'Villa', title: 'Villa mit Pool' }), V(1, { kind: 'Wohnung' })]);
  assert.deepEqual(taste.kinds, { villa: 1, whole: 1 });
  assert.equal(taste.luxShare, 0.5);
  const at = kind => R.tasteScore(L({ kind, locality: null, totalPrice: null }), taste);
  assert.ok(at('Villa') > at('Wohnung'), 'gelikte Villen heben Villen');
  assert.ok(at('Wohnung') > at('Privatzimmer'), 'ganze Unterkunft vor Zimmer');
  const rooms = R.buildTaste([V(1, { kind: 'Privatzimmer' })]);
  assert.ok(R.tasteScore(L({ kind: 'Privatzimmer' }), rooms) > R.tasteScore(L({ kind: 'Wohnung' }), rooms));
});

test('R6-121: Gewicht des Geschmacks wächst bis 5 Likes', () => {
  const share = n => R.scoreListing(L({ rating: 4.8, reviewCount: 50 }), { people: 2, taste: R.buildTaste(Array.from({ length: n }, () => V(1, {}))) })
    .breakdown.find(b => b.key === 'taste').points;
  assert.ok(share(1) < share(3) && share(3) < share(5));
  assert.equal(share(5), share(10));
});

test('R6-118: freier Titel zählt für die Zimmerart nur ohne Art', () => {
  const l = { kind: 'Wohnung', title: 'Penthouse mit Hostel-Feeling' };
  assert.equal(R.luxuryInfo(l).state, true);
  assert.equal(R.WISHES.whole.check(l), true);
  assert.equal(R.luxuryInfo({ title: 'Hostel Penthouse' }).state, false);
  assert.equal(R.luxuryInfo({ kind: 'Privatzimmer', title: 'Penthouse' }).state, false);
});
