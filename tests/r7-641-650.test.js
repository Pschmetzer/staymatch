// R7-641 bis R7-650. Synthetische Daten.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/extras.js');
const { StayMatchExtras: X, StayMatchRank: R, StayMatchParse: P } = globalThis;

test('R7-641 Silvester nennt Partyverbot, Kaution und Mindestnächte gesammelt', () => {
  const x = X.roomExtras({ desc: '', rules: 'Keine Partys. Mindestaufenthalt: 4 Nächte. Kaution 300 €', amen: '', host: '', book: '' });
  assert.equal(x.minNights, 4);
  assert.equal(X.roomExtras({ book: '3-night minimum' }).minNights, 3);
  assert.equal(X.roomExtras({ book: '1 Nacht' }).minNights, null);
  const warn = X.roomNotes(x, { checkin: '2026-12-29', nights: 5, noParties: true }).warn.join('\n');
  assert.match(warn, /Silvester: .*Partyverbot.*Kaution.*mindestens 4 Nächte/);
  assert.doesNotMatch(X.roomNotes(x, { checkin: '2026-06-01', nights: 5, noParties: true }).warn.join('\n'), /Silvester/);
});

test('R7-642 Budget-Topf: Gespartes erhöht die nächste Etappe', () => {
  const pot = { total: 1000, nights: 10, from: '2026-05-01' };
  const items = [{ booked: { checkin: '2026-05-01', nights: 5, total: 350, currency: '€' } }, { booked: { checkin: '2026-04-01', nights: 3, total: 999 } }];
  assert.deepEqual(R.potBudget(pot, items, { checkin: '2026-05-06', nights: 5 }), { budget: 650, rest: 650, saved: 150, unknown: 0 });
  assert.equal(R.potBudget(pot, items, { checkin: '2026-05-01', nights: 5 }).budget, 500, 'die gesuchte Etappe zählt nicht als ausgegeben');
  assert.equal(R.potBudget(pot, items, { checkin: '2026-04-01', nights: 3 }), null, 'vor dem Topf');
  assert.equal(R.potBudget(pot, [{ booked: { checkin: '2026-05-01', nights: 5, total: 1200 } }], { checkin: '2026-05-06', nights: 5 }).budget, null);
  assert.equal(R.potBudget(null, items, { checkin: '2026-05-06', nights: 5 }), null);
});

test('R7-645 Check-out-Check-in-Kette', () => {
  assert.deepEqual(['checkinFrom', 'checkinUntil', 'checkoutBy'].map(k => P.houseRules('Check-in: 16:00 – 20:00\nCheck-out vor 11:00')[k]), [16, 20, 11]);
  const en = P.houseRules('Check-in after 3:00 PM\nCheckout before 11:00 AM');
  assert.deepEqual([en.checkinFrom, en.checkoutBy], [15, 11]);
  assert.equal(P.houseRules('Keine Partys').checkinFrom, undefined);
  const stage = (checkin, checkout, rules, lat) => ({ booked: { checkin, checkout }, houseRules: rules, lat, lon: 0 });
  const a = stage('2026-05-01', '2026-05-03', { checkoutBy: 11 }, 40), b = stage('2026-05-03', '2026-05-05', { checkinFrom: 16 }, 41);
  assert.deepEqual(X.chainNotes([b, a]), ['1 → 2: 11 Uhr raus, ca. 2 h Fahrt, Check-in ab 16 Uhr (ca. 3 h Wartezeit)']);
  assert.match(X.tripsText([a, b]), /Wechsel: 11 Uhr raus/);
  assert.match(X.chainNotes([a, { ...b, houseRules: { checkinFrom: 10, checkinUntil: 12 } }])[0], /nach dem Check-in-Ende um 12 Uhr/);
  assert.deepEqual(X.chainNotes([a, { ...b, booked: { checkin: '2026-05-04' } }]), [], 'keine direkte Folge');
});

test('R7-649 Stammwohnung steht oben', () => {
  const list = [{ id: '1', title: 'A', rating: 4.9, reviewCount: 300 }, { id: '2', title: 'B', rating: 4.1, reviewCount: 5 }];
  assert.equal(R.rankListings(list, {})[0].id, '1');
  const out = R.rankListings(list, { homeId: '2' });
  assert.deepEqual(out.map(l => l.id), ['2', '1']);
  assert.equal(out[0].rank.home, true);
  assert.match(out[0].rank.why[0], /Stammwohnung/);
  assert.equal(R.rankListings(list, { homeId: '9' })[0].id, '1');
});

const D = require('./helpers/dom.js');
test.after(D.closeAll);
test('R7-642/649 Suchpanel: Topf-Zeile und fehlende Stammwohnung', { skip: !D.JSDOM && 'jsdom fehlt' }, async () => {
  const { makePage, chromeMock, searchBody, shadow, until } = D;
  const chrome = chromeMock({ home: { id: '999', title: 'Meine Bude' }, pot: { total: 2000, nights: 10, from: '2027-05-01' } });
  const { doc } = makePage({ body: searchBody(), url: 'https://www.airbnb.de/s/Rom/homes?checkin=2027-05-01&checkout=2027-05-06', chrome });
  const text = await until(() => { const s = shadow(doc, 'sm-search')?.textContent; return s && /Budget-Topf/.test(s) && s; });
  assert.match(text, /Aus deinem Budget-Topf: 1\.000 € für diese Etappe/);
  assert.match(text, /„Meine Bude“ ist heute nicht in den Ergebnissen/);
});
