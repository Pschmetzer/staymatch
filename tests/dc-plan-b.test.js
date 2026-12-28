// IDEEN 827: Plan B fürs Viertel (Suche in Platz 2, wenn im Top-Viertel kaum etwas ins Budget passt).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/core.js');
require('../extension/i18n.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/extras.js');
const X = globalThis.StayMatchExtras;
const skip = !D.JSDOM && 'jsdom nicht installiert';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

const areas = [{ name: 'Gràcia', lat: 41.403, lon: 2.156, total: 80 }, { name: 'Sants', lat: 41.375, lon: 2.134, total: 70 }];
const card = (name, price, extra = {}) => ({ rank: { area: { name }, parts: { price }, ...extra } });
const url = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2027-05-01&checkout=2027-05-05&ne_lat=41.41&ne_lng=2.165&sw_lat=41.395&sw_lng=2.148&cursor=abc&price_max=90';
const ctx = { areas, budgetPerNight: 90 };

test('wenig im Budget im Top-Viertel: Link auf Platz 2 mit denselben Filtern', () => {
  const p = X.planB(url, [card('Gràcia', 1), card('Gràcia', 0.2), card('Gràcia', 0.1), card('Sants', 1)], ctx);
  assert.equal(p.fit, 1);
  assert.equal(p.second, 'Sants');
  const q = new URL(p.url).searchParams;
  assert.ok(Math.abs((+q.get('ne_lat') + +q.get('sw_lat')) / 2 - 41.375) < 1e-4);
  assert.equal(q.get('price_max'), '90');
  assert.equal(q.get('checkin'), '2027-05-01');
  assert.equal(q.get('cursor'), null);
});

test('kein Plan B: genug Auswahl, andere Gegend, kein Budget, kein zweites Viertel, keine Preise', () => {
  const few = [card('Gràcia', 0.1)];
  assert.equal(X.planB(url, [card('Gràcia', 1), card('Gràcia', 1), card('Gràcia', 1)], ctx), null);
  assert.equal(X.planB(url.replace(/ne_lat=[\d.]+/, 'ne_lat=41.60').replace(/sw_lat=[\d.]+/, 'sw_lat=41.58'), few, ctx), null);
  assert.equal(X.planB(url, few, { areas }), null);
  assert.equal(X.planB(url, few, { areas: [areas[0]], budgetPerNight: 90 }), null);
  assert.equal(X.planB(url, [card('Gràcia', null)], ctx), null);
  assert.equal(X.planB('https://www.airbnb.de/wishlists/1', few, ctx), null);
});

test('doppelte Anzeigen und 👎 zählen nicht als Auswahl', () => {
  const p = X.planB(url, [card('Gràcia', 1), card('Gràcia', 1, { twinOf: '1' }), card('Gràcia', 1, { disliked: true })], ctx);
  assert.equal(p.fit, 1);
});

test('Panel: Zeile mit Link, wenn die Reise das hergibt', { skip }, async () => {
  const chrome = chromeMock({ trip: { savedAt: Date.now(), city: 'Barcelona', budget: 100, nights: 4, currency: '€', people: ['a'], wishes: [],
    areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 80 }, { name: 'Sants', lat: 41.375, lon: 2.134, total: 60 }] } });
  const { doc } = makePage({ body: searchBody(), chrome, url: 'https://www.airbnb.de/s/Barcelona/homes?adults=1&checkin=2027-05-01&checkout=2027-05-05&ne_lat=41.405&ne_lng=2.165&sw_lat=41.395&sw_lng=2.155' });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.sm-planb a'));
  const box = shadow(doc, 'sm-search').querySelector('.sm-planb');
  assert.match(box.textContent, /Gràcia: nur 0 Unterkünfte im Budget\./);
  assert.match(box.querySelector('a').textContent, /in Sants suchen/);
  assert.match(box.querySelector('a').href, /ne_lat=41\.38/);
});
