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
