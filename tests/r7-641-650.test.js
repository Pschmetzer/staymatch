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
