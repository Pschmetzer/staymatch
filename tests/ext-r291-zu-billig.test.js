// IDEEN 291: auffällig billig und kaum Bewertungen → Hinweis (kein Beweis)
const test = require('node:test');
const assert = require('node:assert');
require('../extension/core.js');
require('../extension/i18n.js');
require('../extension/strings.js');
require('../extension/parse.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

const flat = (id, price, extra = {}) => ({ id: String(id), title: `Wohnung ${id}`, kind: 'Wohnung in Gràcia', totalPrice: price, isTotal: false, currency: '€', rating: 4.8, reviewCount: 40, ...extra });
const warnOf = (list, id) => R.rankListings(list, { people: 4, nights: 3, wishes: [] }).find(l => l.id === id).rank.warn.join(' | ');
const page = extra => [flat(1, 100), flat(2, 110), flat(3, 120), flat(4, 130), flat(5, 140), flat(6, 40, extra)];

test('291: halber Seitenpreis mit kaum Bewertungen warnt', () => {
  assert.match(warnOf(page({ reviewCount: 1 }), '6'), /Auffällig billig \(\d+ %/);
  assert.match(warnOf(page({ reviewCount: null, rating: null, isNew: true }), '6'), /Auffällig billig/);
});

test('291: bewährt, Zimmer oder normaler Preis warnen nicht', () => {
  assert.doesNotMatch(warnOf(page({ reviewCount: 80 }), '6'), /Auffällig billig/);
  assert.doesNotMatch(warnOf(page({ reviewCount: 1, kind: 'Privatzimmer in Gràcia' }), '6'), /Auffällig billig/);
  assert.doesNotMatch(warnOf(page({ reviewCount: 1 }), '1'), /Auffällig billig/);
});
