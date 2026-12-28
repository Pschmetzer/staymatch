// IDEEN 720: Passt-Wert auf der Unterkunftsseite, auch ohne Weg über die Suche.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
if (D.JSDOM) test.after(D.closeAll);

const PAGE = '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":120}}</script>'
  + '<div data-section-id="BOOK_IT_SIDEBAR"><span>100 € pro Nacht</span><div>400 € Gesamtpreis</div></div>';
const URL_ = 'https://www.airbnb.de/rooms/4242?check_in=2027-03-01&check_out=2027-03-05&adults=2';
const open = async (store = {}, body = PAGE) => {
  const p = D.makePage({ url: URL_, body, chrome: D.chromeMock(store) });
  const box = () => D.shadow(p.doc, 'sm-room')?.querySelector('.box');
  assert.ok(await D.until(box));
  return { p, text: box().textContent };
};

test('Ohne Suche: Wert wird hier berechnet, mit Begründung; gespeichert wird dabei nichts Zusätzliches', { skip }, async () => {
  const { p, text } = await open({ quick: { budgetNight: 120, budgetCurrency: '€', wishes: [] } });
  assert.match(text, /Passt-Wert \d+\/100 · \S+ \(auf dieser Seite berechnet\) · /);
  assert.equal(p.w.chrome.data.lastSearch, undefined);
  assert.equal(p.w.chrome.data.pool, undefined);
});

test('Aus der letzten Suche: deren Wert gilt, nicht neu gerechnet', { skip }, async () => {
  const { text } = await open({ lastSearch: { at: Date.now(), order: ['4242'], scores: [77], top: [] } });
  assert.match(text, /Passt-Wert 77\/100 · .*aus deiner Suche/);
  assert.doesNotMatch(text, /auf dieser Seite berechnet/);
});

test('Zu wenig Angaben: keine Zahl', { skip }, async () => {
  const { text } = await open({}, '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":3}}</script>');
  assert.doesNotMatch(text, /auf dieser Seite berechnet/);
});
