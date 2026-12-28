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

test('R7-649 Stammwohnung steht oben', () => {
  const list = [{ id: '1', title: 'A', rating: 4.9, reviewCount: 300 }, { id: '2', title: 'B', rating: 4.1, reviewCount: 5 }];
  assert.equal(R.rankListings(list, {})[0].id, '1');
  const out = R.rankListings(list, { homeId: '2' });
  assert.deepEqual(out.map(l => l.id), ['2', '1']);
  assert.equal(out[0].rank.home, true);
  assert.match(out[0].rank.why[0], /Stammwohnung/);
  assert.equal(R.rankListings(list, { homeId: '9' })[0].id, '1');
});

const D = require('./helpers/dom.js');
test.after(D.closeAll);
test('R7-642/649 Suchpanel: Topf-Zeile und fehlende Stammwohnung', { skip: !D.JSDOM && 'jsdom fehlt' }, async () => {
  const { makePage, chromeMock, searchBody, shadow, until } = D;
  const chrome = chromeMock({ home: { id: '999', title: 'Meine Bude', lat: 41.4, lon: 2.16 }, pot: { total: 2000, nights: 10, from: '2027-05-01' } });
  const { doc } = makePage({ body: searchBody(), url: 'https://www.airbnb.de/s/Rom/homes?checkin=2027-05-01&checkout=2027-05-06', chrome });
  const text = await until(() => { const s = shadow(doc, 'sm-search')?.textContent; return s && /Budget-Topf/.test(s) && s; });
  assert.match(text, /Aus deinem Budget-Topf: 1\.000 € für diese Etappe/);
  assert.match(text, /„Meine Bude“ ist heute nicht in den Ergebnissen/);
});

test('R7-650 gestrichene Schlüsse zählen nicht mehr', () => {
  const taste = R.buildTaste([{ vote: 1, rating: 4.9, pricePerNight: 100, currency: '€', kind: 'Loft in Mitte' }, { vote: -1, locality: 'Wedding', pricePerNight: 50 }]);
  assert.deepEqual(R.learnedKinds(taste), ['whole', 'loft']);
  const off = R.dropTaste(taste, ['price', 'rating', 'kind', 'dislike']);
  assert.deepEqual([off.avgPricePerNightByCurrency, off.minRating, R.learnedKinds(off), off.dislikedLocalities], [{}, null, [], undefined]);
  assert.equal(R.dropTaste(taste, []), taste);
});

test('R7-650 Popup: Schluss streichen und zurücksetzen', { skip: !D.JSDOM && 'jsdom fehlt' }, async () => {
  const fs = require('node:fs'), path = require('node:path');
  const chrome = D.chromeMock({ 'l:1': { id: '1', vote: 1, rating: 4.9, pricePerNight: 100, currency: '€' } });
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window; w.chrome = chrome; D.track(w);
  for (const f of ['core.js', 'i18n.js', 'strings.js', 'rank.js', 'hints.js', 'extras.js', 'import.js', 'popup.js']) w.eval(D.src(f));
  const box = w.document.getElementById('profile');
  const btn = await D.until(() => box.querySelector('button[aria-label*="100"]'));
  btn.click();
  await D.until(() => chrome.data.tasteOff && /Gestrichen: Preis/.test(box.textContent));
  assert.deepEqual(chrome.data.tasteOff, ['price']);
  assert.doesNotMatch(box.textContent, /≈ 100/);
  // Budget-Topf im Popup speichern und wieder ausschalten
  const set = (id, v) => { w.document.getElementById(id).value = v; w.document.getElementById(id).dispatchEvent(new w.Event('change')); };
  set('potTotal', '900'); set('potNights', '9'); set('potFrom', '2027-05-01');
  await D.until(() => chrome.data.pot);
  assert.deepEqual({ ...chrome.data.pot }, { total: 900, nights: 9, from: '2027-05-01' });
  set('potTotal', '');
  await D.until(() => !chrome.data.pot);
  assert.equal(chrome.data.pot, undefined);
});

test('Review #292: Mindestnächte, Check-in-Zeiten und Wechsel', () => {
  assert.equal(X.roomExtras({ book: '120-night minimum' }).minNights, null);
  assert.equal(X.roomExtras({ rules: 'Minimum stay: 120 nights' }).minNights, null);
  const t = s => P.houseRules(s);
  assert.deepEqual([t('Check-in:\n16:00 – 20:00\nCheck-out:\n11:00').checkinFrom, t('Check-out:\n11:00').checkoutBy], [16, 11]);
  for (const s of ['Check-in bis 22 Uhr', 'Check-in before 10 PM']) assert.deepEqual([t(s).checkinFrom, t(s).checkinUntil], [undefined, 22], s);
  assert.equal(t('Check-in: flexibel\n22 Uhr Nachtruhe').checkinFrom, undefined);
  const stage = (checkin, checkout, rules, lat) => ({ booked: { checkin, checkout }, houseRules: rules, lat, lon: lat == null ? null : 0 });
  const a = stage('2026-05-01', '2026-05-03', { checkoutBy: 11 }, 40);
  const night = X.chainNotes([a, stage('2026-05-03', '2026-05-05', { checkinFrom: 16, checkinUntil: 0 }, 41)])[0];
  assert.match(night, /Wartezeit/);
  assert.doesNotMatch(night, /nach dem Check-in-Ende/);
  assert.deepEqual(X.chainNotes([a, stage('2026-05-03', '2026-05-05', { checkinFrom: 16 }, null)]), [], 'ohne Fahrzeit kein Urteil');
  assert.match(X.chainNotes([a, stage('2026-05-03', '2026-05-05', { checkinUntil: 12 }, 41)])[0], /Check-in bis 12 Uhr \(Ankunft nach/);
});

test('Review #292: volle Sicherung trägt Topf, Stammwohnung und gestrichene Schlüsse', async () => {
  const I = globalThis.StayMatchImport || require('../extension/import.js') && globalThis.StayMatchImport;
  const parsed = I.parseImport(JSON.stringify({ format: I.FORMAT, version: 1, listings: {}, pot: { total: 900, nights: 9, from: '2027-05-01' }, home: { id: '7', title: 'Bude', lat: 41, lon: 2, x: 1 }, tasteOff: ['price', 'lux', 'unsinn'] }));
  const data = { home: { id: '1' } }, written = {};
  await I.applyExtras({ get: async () => data, set: async o => Object.assign(written, o) }, parsed);
  assert.deepEqual(written, { pot: { total: 900, nights: 9, from: '2027-05-01' }, tasteOff: ['price', 'lux'] });
  assert.equal(parsed.prefs.home.x, undefined);
});
