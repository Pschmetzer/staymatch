// Nr. 190: Bewertungen nach Gruppenreisen filtern.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/i18n.js');
require('../extension/hints.js');
const H = globalThis.StayMatchHints;
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

test('groupReviews: nur ausdrückliche Gruppen-Nennungen', () => {
  const yes = ['Wir waren mit Freunden da', 'Perfekt für unsere Gruppe', 'Great for a group of six', 'Stayed with friends', 'Wir waren zu fünft', 'Super séjour entre amis'];
  const no = ['Der Gastgeber war sehr freundlich', 'Friendly host', 'Ruhige Lage, sauber', 'Mein Freund und ich waren zufrieden'];
  assert.deepEqual(H.groupReviews([...yes, ...no]), yes);
  assert.deepEqual(H.groupReviews(null), []);
});

const review = x => `<div data-review-id="${x.length}">${x}</div>`;
const page = texts => D.makePage({
  url: 'https://www.airbnb.de/rooms/111?check_in=2026-05-01&check_out=2026-05-05&adults=5',
  head: '<meta property="og:title" content="Loft">',
  body: `<div data-section-id="BOOK_IT_SIDEBAR">120 € Nacht</div><div data-section-id="REVIEWS_DEFAULT">${texts.map(review).join('')}</div>`,
  test: { roomDelay: 0, debounce: 10, roomRetry: 1e6 },
});

test('Unterkunftsseite: Abschnitt zeigt nur die Gruppen-Stimmen', { skip }, async () => {
  const { w } = page(['Wir waren mit Freunden da, <b>sauber</b> und ruhig.', 'Als Paar sehr schön, tolle Lage hier.']);
  const root = () => w.__STAYMATCH_TEST__.shadow('sm-room');
  await D.until(() => root()?.querySelector('details[data-key="group"]'));
  const d = root().querySelector('details[data-key="group"]');
  assert.match(d.querySelector('summary').textContent, /1 von 2/);
  assert.equal(d.querySelectorAll('li').length, 1);
  assert.match(d.textContent, /mit Freunden/);
});

test('Unterkunftsseite: ohne Gruppen-Stimme steht ein Satz statt eines leeren Abschnitts', { skip }, async () => {
  const { w } = page(['Als Paar sehr schön, tolle Lage hier.']);
  const root = () => w.__STAYMATCH_TEST__.shadow('sm-room');
  assert.ok(await D.until(() => /Keine der 1 gelesenen/.test(root()?.textContent || '')));
});
