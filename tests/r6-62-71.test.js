// R6-62 bis R6-71: Preis zum Median, Stand der Auswertung, Titel bei Sammlung, Ausblenden, Plakette
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom fehlt';
require('../extension/core.js');
require('../extension/i18n.js');
require('../extension/parse.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

test('R6-62: Preis relativ zum Median, auch ohne Budget', () => {
  const list = [60, 80, 100, 101, 140].map((p, i) => ({ id: String(i), totalPrice: p, isTotal: false, currency: '€' }));
  const info = Object.fromEntries(R.rankListings(list, {}).map(l => [l.id, l.rank.info.join(' | ')]));
  assert.match(info[0], /40 % unter dem Median dieser Suche/);
  assert.match(info[4], /40 % über dem Median dieser Suche/);
  assert.doesNotMatch(info[3], /Median dieser Suche/); // 1 % Abstand ist Rauschen
  for (const l of R.rankListings(list.slice(0, 4), {})) assert.doesNotMatch(l.rank.info.join(), /Median dieser Suche/); // zu wenige Preise
});

const box = doc => D.shadow(doc, 'sm-search')?.querySelector('.box');
const boot = async (opt = {}) => {
  const p = D.makePage({ body: D.searchBody(), ...opt });
  await D.until(() => box(p.doc));
  return p;
};
test.afterEach(() => D.closeAll());

test('R6-63: Alter des Stands erscheint beim Wiedereinblenden', { skip }, async () => {
  const { w, doc } = await boot();
  assert.doesNotMatch(box(doc).textContent, /Stand vor/);
  const real = w.Date.now;
  w.Date.now = () => real() + 12 * 60000;
  doc.dispatchEvent(new w.Event('visibilitychange'));
  await D.until(() => /Stand vor 12 Min\./.test(box(doc).textContent));
  assert.match(box(doc).textContent, /Stand vor 12 Min\./);
});

const otherPage = () => ({ key: null, pages: ['18'], items: { 999: { id: '999', title: 'Von Seite 2', totalPrice: 700, isTotal: true, currency: '€', rating: 4.7, reviewCount: 30, beds: 4, page: '18' } } });
const URL1 = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4';
const withPool = () => {
  require('../extension/pool.js');
  return D.chromeMock({ pool: { ...otherPage(), key: globalThis.StayMatchPool.poolKey(URL1), at: Date.now() } });
};

test('R6-64: Titel nennt bei mehreren Seiten die Sammlung', { skip }, async () => {
  const one = await boot();
  assert.match(box(one.doc).querySelector('.head').textContent, /Top 3 /);
  assert.doesNotMatch(box(one.doc).querySelector('.head').textContent, /Seiten\)/);
  const two = await boot({ chrome: withPool() });
  assert.match(box(two.doc).querySelector('.head').textContent, /Top 3 aus 5 \(2 Seiten\)/);
});
