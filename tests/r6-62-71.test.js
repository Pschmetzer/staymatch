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

test('R6-65: einzelne Unterkunft ausblenden und wieder einblenden, ohne 👎', { skip }, async () => {
  const { doc, chrome } = await boot();
  const names = () => [...box(doc).querySelectorAll('.item.hotel .name')].map(a => a.textContent);
  const first = names()[0];
  box(doc).querySelector('[data-sm="hide"]').click();
  await D.until(() => !names().includes(first));
  assert.ok(!names().includes(first));
  assert.match(box(doc).textContent, /1 Unterkunft ausgeblendet/);
  assert.equal(chrome.data.pool.hidden.length, 1);
  assert.ok(!Object.keys(chrome.data).some(k => chrome.data[k]?.vote === -1), 'kein 👎 gespeichert');
  box(doc).querySelector('[data-sm="restore"]').click();
  await D.until(() => names().includes(first));
  assert.ok(names().includes(first));
  assert.ok(!chrome.data.pool.hidden?.length);
});

test('R6-67: Plakette sitzt links unten am Foto, nicht oben rechts', { skip }, async () => {
  const { w, doc } = await boot();
  const b = doc.querySelector('[data-staymatch-badge]'), card = b.parentElement;
  // links sitzt die Plakette per badge.css (IDEEN 541), inline bleibt nur die gemessene Höhe
  const css = D.src('badge.css');
  assert.match(css, /left: 12px !important/);
  assert.doesNotMatch(css, /\bright:/);
  assert.equal(b.style.left, '');
  assert.match(b.dataset.level, /^(good|mid|weak)$/);
  card.querySelector('img').getBoundingClientRect = () => ({ height: 200, bottom: 300 });
  card.getBoundingClientRect = () => ({ top: 100 });
  w.dispatchEvent(new w.Event('resize'));
  await D.until(() => b.style.top === '188px');
  assert.equal(b.style.top, '188px');
});

test('R6-68: Plakette kurz, lang bei Fokus und Hover, Enter öffnet die Begründung', { skip }, async () => {
  const { w, doc } = await boot();
  const b = doc.querySelector('[data-staymatch-badge]');
  assert.match(b.textContent, /^(#[123] )?\d+$/);
  b.focus();
  assert.match(b.textContent, /^(#[123] )?StayMatch \d+ · /);
  b.blur();
  assert.match(b.textContent, /^(#[123] )?\d+$/);
  b.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(b.getAttribute('aria-expanded'), 'true'); // Begründung klappt an der Karte auf (Backlog 707)
  assert.ok(b.parentElement.querySelector('[data-staymatch-why]'));
});

test('R6-69: Plakette hat Rolle und sprechenden Namen', { skip }, async () => {
  const { doc } = await boot();
  const b = doc.querySelector('[data-staymatch-badge]');
  assert.equal(b.getAttribute('role'), 'button');
  assert.match(b.getAttribute('aria-label'), /^(Platz [123]\. )?StayMatch Passt-Wert \d+ von 100\. /);
  const shot = await boot({ chrome: D.chromeMock({ settings: { scoreOnly: true } }) });
  const n = shot.doc.querySelector('[data-staymatch-badge]');
  assert.equal(n.getAttribute('role'), 'note');
  assert.match(n.getAttribute('aria-label'), /^StayMatch Passt-Wert \d+ von 100$/);
  assert.equal(n.getAttribute('tabindex'), null);
});
