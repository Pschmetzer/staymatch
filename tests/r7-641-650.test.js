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
