// R7-41/42: ohne gelesene Währung kein erfundenes „€“; Preise gerundet und gruppiert. Synthetische Daten.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/rank.js');
require('../extension/extras.js');
require('../extension/reminders.js');
const { StayMatchRank: R, StayMatchExtras: X } = globalThis;

test('R7-41: Preisanker und Sternepreis ohne Währung zeigen kein „€“, mit Währung schon', () => {
  const list = cur => Array.from({ length: 12 }, (_, i) => ({ id: String(i), totalPrice: 100 + i * 20, isTotal: false, currency: cur, rating: 4 + i / 12, reviewCount: 20 }));
  const none = X.priceAnchor(list(null), { nights: 2 });
  assert.equal(none.currency, null);
  assert.ok(!none.text.includes('€'), none.text);
  assert.ok(!X.starPrice(list(null), { nights: 2 }).includes('€'));
  assert.equal(X.priceAnchor(list('USD'), { nights: 2 }).currency, '$');
  assert.match(X.starPrice(list('USD'), { nights: 2 }), /\$/);
});

test('R7-41: „Rate den Preis“ ohne Währung nennt keine', () => {
  require('../extension/games.js');
  const all = [], body = { replaceChildren: (...c) => all.push(...c) };
  const h = (tag, attrs, ...kids) => ({ tag, attrs, kids, focus() {} });
  globalThis.StayMatchContent = { h, overlay: () => ({ body, close() {} }) };
  const list = [1, 2, 3].map(i => ({ id: String(i), totalPrice: 100 * i }));
  globalThis.StayMatchGames.openPriceGame({ list, nights: 1, perNight: l => l.totalPrice, money: R.money, photo: () => null });
  delete globalThis.StayMatchContent;
  const text = JSON.stringify(all);
  assert.ok(text.includes('Preis pro Nacht'), text);
  assert.ok(!text.includes('€'), text);
});

test('R7-42: Preis pro Person und Kalendertext sind gruppiert', () => {
  const r = R.scoreListing({ id: '1', totalPrice: 3704, isTotal: true, currency: '€' }, { people: 2, nights: 3 });
  assert.match(r.priceLine.text, /3\.704 €.*1\.852 pro Person/);
  const ics = globalThis.StayMatchReminders.ics({ 1: { id: '1', title: 'Loft', booked: { checkin: '2099-05-01', total: 3704.4, currency: '€' } } });
  assert.ok(ics.includes('3.704 €'), ics);
});
