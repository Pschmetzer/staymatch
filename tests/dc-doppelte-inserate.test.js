// IDEEN 826: Dieselbe Wohnung, mehrfach eingestellt, auf der Suchseite zusammenfassen.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/i18n.js');
require('../extension/parse.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

const flat = (id, price, extra = {}) => ({ id, title: `Wohnung ${id}`, kind: 'Wohnung', rating: 4.8, reviewCount: 50, totalPrice: price, currency: '€', isTotal: true,
  lat: 41.4000, lon: 2.1600, bedrooms: 2, beds: 3, images: [`https://a0.muscache.com/im/pictures/abcdef123456.jpg?im_w=720`], ...extra });
const rank = list => R.rankListings(list, { people: 2, nights: 4, wishes: [] });
const by = (out, id) => out.find(l => l.id === id);

test('gleiche Lage und gleiches Foto: die günstigste Anzeige vertritt die Wohnung', () => {
  const out = rank([flat('1', 600), flat('2', 500, { lat: 41.4005, images: ['https://a0.muscache.com/im/pictures/abcdef123456.jpg'] }), flat('3', 700, { images: ['https://a0.muscache.com/im/pictures/zzzzzz999999.jpg'] })]);
  assert.deepEqual(by(out, '2').rank.twins, ['1']);
  assert.equal(by(out, '1').rank.twinOf, '2');
  assert.equal(by(out, '1').rank.unsuitable, true);
  assert.match(by(out, '1').rank.unsuitableReasons[0], /doppelt.*Wohnung 2/);
  assert.ok(by(out, '2').rank.why.some(w => /2-mal.*günstigste/.test(w)));
  assert.equal(by(out, '3').rank.twinOf, undefined);
});

test('weit weg, andere Zimmerzahl, mehrere Einheiten oder ohne Lage: nichts zusammenfassen', () => {
  for (const other of [{ lat: 41.41 }, { bedrooms: 1 }, { multiUnit: true }, { lat: null, lon: null }, { images: [] , image: null }]) {
    const out = rank([flat('1', 600), flat('2', 500, other)]);
    assert.ok(out.every(l => !l.rank.twinOf && !l.rank.twins), JSON.stringify(other));
  }
});

test('ohne vergleichbaren Preis keine Behauptung „günstigste“; drei Anzeigen über Ketten', () => {
  const pic = n => `https://a0.muscache.com/im/pictures/photo-${n}.jpg`;
  const out = rank([flat('1', null, { images: [pic('aaaaaa')] }), flat('2', 500, { images: [pic('aaaaaa'), pic('bbbbbb')] }), flat('3', 400, { images: [pic('bbbbbb')] })]);
  const main = out.find(l => l.rank.twins);
  assert.equal(main.rank.twins.length, 2);
  assert.ok(main.rank.why.some(w => /3-mal/.test(w) && !/günstigste/.test(w)));
});
