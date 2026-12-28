// IDEEN 722: Gesamtpreis pro Person aus der Buchungsbox.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
if (D.JSDOM) test.after(D.closeAll);

const LD = '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":120}}</script>';
const panel = async (adults, book, store = {}) => {
  const p = D.makePage({ url: `https://www.airbnb.de/rooms/4242?check_in=2027-03-01&check_out=2027-03-05&adults=${adults}`,
    body: `${LD}<div data-section-id="BOOK_IT_SIDEBAR">${book}</div>`, chrome: D.chromeMock(store) });
  const box = () => D.shadow(p.doc, 'sm-room')?.querySelector('.box');
  assert.ok(await D.until(box));
  return box().textContent.replace(/\s+/g, ' ');
};
const BOOK = '<span>100 € pro Nacht</span><div>500 € Gesamtpreis</div>';

test('Gruppe: Gesamtpreis durch Personen', { skip }, async () => {
  assert.match(await panel(4, BOOK), /125 € pro Person insgesamt \(500 € durch 4\)/);
});

test('Allein oder ohne Gesamtpreis in der Box: keine Zeile, auch kein gespeicherter Preis', { skip }, async () => {
  assert.doesNotMatch(await panel(1, BOOK), /pro Person insgesamt/);
  assert.doesNotMatch(await panel(4, '<span>100 € pro Nacht</span>', { 'l:4242': { id: '4242', stayTotal: 999, currency: '€', visits: 1, lastSeen: 1 } }), /pro Person insgesamt/);
});
