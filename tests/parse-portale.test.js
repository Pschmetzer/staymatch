// IDEEN Nr. 397: Parser für Booking.com und Vrbo. Selbst gebaute Karten, kein echtes HTML der Portale.
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM, polyfillInnerText } = require('./helpers/dom.js');
const skip = !JSDOM && 'jsdom nicht installiert (npm ci --prefix tests)';
require('../extension/parse.js');
require('../extension/rank.js');
const Booking = require('../extension/parse-booking.js');
const Vrbo = require('../extension/parse-vrbo.js');

const doc = (body, url) => { const win = new JSDOM(body, { url }).window; polyfillInnerText(win); return win.document; };
const booking = ({ slug = 'loft-gracia', price = '€ 1.234', nights = '3 Nächte, 2 Erwachsene', taxes = '+ € 20 Steuern und Gebühren' } = {}) => `<div data-testid="property-card">
  <a data-testid="title-link" href="/hotel/es/${slug}.de.html?aid=1&label=x"><div data-testid="title">Loft ${slug}</div></a>
  <span data-testid="address">Gràcia, Barcelona</span>
  <div data-testid="review-score"><div>8,6</div><div>Hervorragend</div><div>1.234 Bewertungen</div></div>
  <div data-testid="recommended-units"><div>Ganzes Apartment</div><div>2 Schlafzimmer</div><div>3 Betten</div></div>
  <img src="https://cf.bstatic.com/a.jpg"><img src="https://boese.example/b.jpg">
  <div data-testid="price-for-x-nights">${nights}</div>
  <span data-testid="price-and-discounted-price">${price}</span><div data-testid="taxes-and-charges">${taxes}</div></div>`;

test('Booking: gleiche Form wie Airbnb, Note auf 0–5, Gesamtpreis, Adresse ohne Parameter', { skip }, () => {
  const [l, ...more] = Booking.parseSearch(doc(booking() + booking(), 'https://www.booking.com/searchresults.html'));
  assert.equal(more.length, 0, 'doppelte Karte nur einmal');
  assert.deepEqual([l.id, l.url, l.title, l.locality, l.kind], ['booking:es/loft-gracia', 'https://www.booking.com/hotel/es/loft-gracia.de.html', 'Loft loft-gracia', 'Gràcia', 'Ganzes Apartment']);
  assert.deepEqual([l.rating, l.reviewCount, l.totalPrice, l.currency, l.isTotal, l.feesIncluded], [4.3, 1234, 1234, '€', true, false]);
  assert.deepEqual([l.bedrooms, l.beds], [2, 3]);
  assert.deepEqual(l.images, ['https://cf.bstatic.com/a.jpg']);
});

test('Booking: ohne Nächte-Angabe bleibt die Einheit offen; fremde Links fallen weg', { skip }, () => {
  const [l] = Booking.parseSearch(doc(booking({ nights: '', taxes: 'Inkl. Steuern und Gebühren' }), 'https://www.booking.com/x'));
  assert.deepEqual([l.isTotal, l.priceWord, l.feesIncluded], [false, false, true]);
  const bad = booking().replace('href="/hotel', 'href="https://boese.example/hotel');
  assert.deepEqual(Booking.parseSearch(doc(bad, 'https://www.booking.com/x')), []);
});

const vrbo = `<div data-stid="lodging-card-responsive"><a data-stid="open-hotel-information" href="/1234567ha?chkin=2027-05-01"></a>
  <h3>Haus am Meer</h3><div>3 Schlafzimmer</div><div>5 Betten</div><div>9.4/10 Außergewöhnlich (23 Bewertungen)</div>
  <div>€ 150 pro Nacht</div><div>€ 900 gesamt</div><div>inkl. Steuern und Gebühren</div></div>`;

test('Vrbo: Preis, Note und Betten aus den Textzeilen', { skip }, () => {
  const [l] = Vrbo.parseSearch(doc(vrbo, 'https://www.vrbo.com/search'));
  assert.deepEqual([l.id, l.url, l.title, l.rating, l.reviewCount], ['vrbo:1234567ha', 'https://www.vrbo.com/1234567ha', 'Haus am Meer', 4.7, 23]);
  assert.deepEqual([l.totalPrice, l.isTotal, l.feesIncluded, l.bedrooms, l.beds], [900, true, true, 3, 5]);
});

test('beide: leere Seite ergibt [], die Wertung nimmt die Ergebnisse an', { skip }, () => {
  for (const P of [Booking, Vrbo]) assert.deepEqual(P.parseSearch(doc('<p>nichts</p>', 'https://www.booking.com/x')), []);
  const list = [...Booking.parseSearch(doc(booking(), 'https://www.booking.com/x')), ...Vrbo.parseSearch(doc(vrbo, 'https://www.vrbo.com/x'))];
  const ranked = globalThis.StayMatchRank.rankListings(list, { nights: 3, people: 2, budgetPerNight: 400, wishes: [] });
  assert.equal(ranked.length, 2);
  assert.ok(ranked.every(l => l.rank.score >= 0 && l.rank.score <= 100));
});
