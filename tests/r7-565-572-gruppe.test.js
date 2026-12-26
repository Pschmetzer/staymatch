// R7-565, R7-569, R7-572: Hinweise für Gruppen, zwei Paare und Aussicht.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js'); require('../extension/i18n.js'); require('../extension/strings.js');
require('../extension/parse.js'); require('../extension/rank.js'); require('../extension/extras.js');
const X = globalThis.StayMatchExtras;

test('R7-565: Mindestalter und Besucherverbot warnen Party-Gruppen, sonst nur Hinweis', () => {
  const x = X.roomExtras({ rules: 'Mindestalter 25. Keine Besucher.' });
  const party = X.roomNotes(x, { people: 4, tripPeople: 4, partyPeople: 2 });
  assert.ok(party.warn.some(w => /Mindestalter 25/.test(w)));
  assert.ok(party.warn.some(w => /Keine Besucher/.test(w)));
  const calm = X.roomNotes(x, { people: 4, tripPeople: 4, partyPeople: 1 });
  assert.equal(calm.warn.length, 0);
  assert.ok(calm.info.some(w => /Mindestalter 25/.test(w)));
});

test('R7-569: zwei Paare brauchen zwei Doppelbetten in zwei Schlafzimmern', () => {
  const K = globalThis.StayMatchRank;
  const good = { bedrooms: 2, beds: 2, bedKinds: { double: 2 } };
  const oneRoom = { bedrooms: 1, beds: 2, bedKinds: { double: 2 } };
  const oneDouble = { bedrooms: 2, beds: 3, bedKinds: { double: 1, single: 2 } };
  const partly = { bedrooms: 2, beds: 4, bedKinds: { double: 1 } };
  assert.equal(K.couplesGap(good), null);
  assert.equal(K.couplesGap(oneRoom), 'rooms');
  assert.equal(K.couplesGap(oneDouble), 'beds');
  assert.equal(K.couplesGap(partly), null);
  assert.equal(K.couplesGap({}), null);
  assert.equal(K.bedScore(oneDouble, 4, false), 1);
  assert.equal(K.bedScore(oneDouble, 4, false, 0, true), 0.25);
  assert.equal(K.bedScore(good, 4, false, 0, true), 1);
  assert.equal(K.bedScore(oneDouble, 6, false, 0, true), K.bedScore(oneDouble, 6, false));
  const l = { id: '1', title: 'Wohnung', totalPrice: 100, ...oneRoom };
  assert.ok(K.scoreListing(l, { people: 4, adults: 4, nights: 2, couples: true }).warn.some(w => /nur ein Schlafzimmer/.test(w)));
  assert.ok(!K.scoreListing(l, { people: 4, adults: 4, nights: 2 }).warn.some(w => /Zwei Paare/.test(w)));
  const x = X.roomExtras({});
  assert.ok(X.roomNotes(x, { people: 4, couples: true, ...oneDouble }).warn.some(w => /keine zwei Doppelbetten/.test(w)));
  assert.ok(!X.roomNotes(x, { people: 4, ...oneDouble }).warn.some(w => /Zwei Paare/.test(w)));
});

test('R7-572: Dachterrasse zählt als Aussicht, eine verneinte nicht', () => {
  for (const s of ['Große Dachterrasse', 'Private rooftop terrace', 'Roof terrace']) assert.equal(X.features(s).view, true, s);
  assert.equal(X.features('Keine Dachterrasse').view, undefined);
  assert.equal(X.EXTRA_WISHES.view.check(X.roomExtras({ desc: 'Einfache Wohnung mit Dachterrasse.' })), true);
});
