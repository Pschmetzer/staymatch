// R7-501 bis R7-520: Nachträge zum Backlog-Text (Rabatt mit Daten, Bayes-Sterne, Schlafplatz-Preis, Storno-Frist,
// gemischte Preisanzeige, Nachschau-Erinnerung, Sauberkeit, Saison-Bewertungen).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
require('../extension/reminders.js');
const { StayMatchParse: P } = globalThis;

test('R7-501: Last-Minute und Frühbucher erkennen, Inseratsname zählt nicht', () => {
  assert.equal(P.dealKind('Last-Minute-Rabatt'), 'lastMinute');
  assert.equal(P.dealKind('Early bird discount: 10% off'), 'earlyBird');
  assert.equal(P.dealKind('LAST_MINUTE_DISCOUNT', { badge: true }), 'lastMinute');
  assert.equal(P.dealKind('Frühbucher', { badge: true }), 'earlyBird');
  assert.equal(P.dealKind('Last Minute Loft'), null);
  assert.equal(P.dealKind('200 € pro Nacht'), null);
});

test('R7-503: Sternpreis rechnet mit Bayes-Sternen (wenige Bewertungen ziehen zur Mitte)', () => {
  const { StayMatchRank: R, StayMatchExtras: X } = globalThis;
  assert.ok(Math.abs(R.bayesStars(5, 20) - 4.8) < 1e-9);
  const list = Array.from({ length: 12 }, (_, i) => ({ rating: 4.4 + i * 0.05, reviewCount: 20, totalPrice: 100 + i * 5, isTotal: false, currency: '€' }));
  // Bayes halbiert bei 20 Bewertungen die Abstände: 0,1 Bayes-Sterne kosten 20 €, nicht 10 €
  assert.match(X.starPrice(list, {}), /etwa 20/);
});

test('R7-516: Storno-Abwägung nennt die Frist in Tagen vor der Anreise', () => {
  const X = globalThis.StayMatchExtras;
  const top = [{ id: 'a', currency: '€', rank: { score: 80, stay: 408 } }, { id: 'b', currency: '€', rank: { score: 78, stay: 400 } }];
  const known = new Map([['a', { cancellation: { kind: 'free', until: '5. Mai' } }], ['b', { cancellation: { kind: 'strict' } }]]);
  assert.match(X.cancelTradeoff(top, known, '2027-05-10'), /8 € mehr .* bis 5 Tage vor der Anreise/);
  assert.match(X.cancelTradeoff(top, known), /bis 5\. Mai$/);
});

test('R7-518: Nachschau morgen um 10, verfällt nach drei Tagen', () => {
  const R = globalThis.StayMatchReminders, now = new Date(2027, 0, 31, 22, 0).getTime();
  const when = R.revisitAt(now);
  assert.equal(when, new Date(2027, 1, 1, 10, 0).getTime());
  const l = { 'l:1': { id: '1', title: 'Wohnung X', revisit: { when } } };
  assert.equal(R.planRevisit(l, now)[0].when, when);
  assert.equal(R.planRevisit(l, when + 864e5)[0].when, when + 864e5 + 60e3);
  assert.equal(R.planRevisit(l, when + 4 * 864e5).length, 0);
  assert.equal(R.planRevisit({ 'l:1': { id: '1', revisit: null } }, now).length, 0);
  assert.equal(R.idOfRevisit(R.revisitName('1')), '1');
  assert.equal(R.idOfAlarm(R.revisitName('1')), null);
});

const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test('R7-518: Service Worker plant den Wecker, meldet einmal und erledigt die Nachschau', { skip }, async () => {
  const vm = require('node:vm');
  const chrome = D.chromeMock({ 'l:1': { id: '1', title: 'Wohnung X', revisit: { when: Date.now() + 3600e3 } } });
  const alarms = new Map(), notes = []; let onAlarm;
  Object.assign(chrome, {
    alarms: { onAlarm: { addListener: f => { onAlarm = f; } }, getAll: async () => [...alarms].map(([name, scheduledTime]) => ({ name, scheduledTime })), create: async (n, o) => { alarms.set(n, o.when); }, clear: async n => { alarms.delete(n); } },
    notifications: { create: async (id, o) => { notes.push([id, o.message]); } },
    permissions: { contains: async () => true, onAdded: { addListener() {} }, onRemoved: { addListener() {} } },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {} },
  });
  chrome.runtime.onStartup = chrome.runtime.onInstalled = { addListener() {} };
  const ctx = vm.createContext({ chrome, console, setTimeout, URL, TextEncoder });
  ctx.self = ctx;
  ctx.importScripts = (...files) => files.forEach(f => vm.runInContext(D.src(f), ctx));
  vm.runInContext(D.src('background.js'), ctx);
  await new Promise(r => setTimeout(r, 30));
  assert.equal([...alarms.keys()].join(), 'sm-revisit:1');
  await onAlarm({ name: 'sm-revisit:1' });
  await new Promise(r => setTimeout(r, 30));
  assert.equal(notes.length, 1);
  assert.match(notes[0][1], /Wohnung X/);
  assert.equal(chrome.data['l:1'].revisit, null);
  assert.equal(alarms.size, 0);
});

test('R7-519: Wunsch „sauber“ fällt bei Sauberkeit unter 4,6 auch in der Suche durch', () => {
  const R = globalThis.StayMatchRank;
  assert.equal(R.reviewConflicts(null, ['clean'], { clean: 4.5 }).length, 1);
  assert.equal(R.reviewConflicts(null, ['clean'], { clean: 4.6 }).length, 0);
  assert.equal(R.reviewConflicts(null, ['quiet'], { clean: 3 }).length, 0);
  const l = { id: '1', title: 'A', kind: 'Wohnung', rating: 4.9, reviewCount: 50, totalPrice: 300, isTotal: true, currency: '€' };
  const [r] = R.rankListings([l], { people: 2, nights: 3, wishes: ['clean'], known: new Map([['1', { subRatings: { clean: 4.2 } }]]) });
  assert.ok(r.rank.warn.some(w => /Sauberkeit laut Airbnb nur 4,2/.test(w)));
});

test('R7-520: Bewertungen aus dem Reisemonat zu Kälte oder Hitze', () => {
  const H = globalThis.StayMatchHints, now = Date.UTC(2026, 11, 26);
  const texts = ['Anna · Januar 2026\nDie Heizung war kaputt. Sonst schön.', 'Ben · August 2026\nOben war es sehr heiß.', 'Cem · vor 1 Jahr\nEs war kalt.', 'Dora · Januar 2025\nTolle Lage.'];
  const jan = H.seasonReviews(texts, '2027-01-10', { now });
  assert.equal(jan.kind, 'cold');
  assert.deepEqual(jan.quotes, ['Die Heizung war kaputt.']);
  assert.deepEqual(H.seasonReviews(texts, '2027-08-10', { now }).quotes, ['Oben war es sehr heiß.']);
  assert.equal(H.seasonReviews(texts, '2027-04-10', { now }), null);
  assert.equal(H.seasonReviews(texts, null, { now }), null);
  assert.equal(H.seasonReviews(['Jan · January 2026\nPlenty of hot water.'], '2027-01-10', { lat: -33, now }), null);
});
