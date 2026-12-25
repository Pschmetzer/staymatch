// Backlog R6-11 bis R6-20: Luxus-Filter, Hinweise, Hotel, Sterne, Galerie. Synthetische Seiten (kein echtes Airbnb).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { chromeMock, searchBody, DEFAULT, shadow, until } = D;
require('../extension/core.js');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
test.after(D.closeAll);

const TRIP = { savedAt: 1, city: 'Barcelona', people: ['a', 'b'], nights: 4, budget: 2400, checkin: '2026-05-01', areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 82, min: 70, minName: 'Lena' }] };
async function panel(store = {}, body = searchBody(), opts = {}) {
  const env = D.makePage({ body, chrome: chromeMock({ trip: TRIP, ...store }), ...opts });
  const root = () => shadow(env.doc, 'sm-search');
  const box = () => root()?.querySelector('.box');
  assert.ok(await until(box), 'Panel fehlt');
  return { ...env, box, root };
}
const names = box => [...box().querySelectorAll('.item.hotel .name')].map(a => a.textContent);
// eine Luxus-Unterkunft, ein Zimmer (klar kein Luxus), zwei ohne Befund
const MIXED = searchBody([
  { ...DEFAULT[0], title: 'Penthouse am Park' },
  { ...DEFAULT[1], kind: 'Privatzimmer in Gràcia', title: 'Zimmer B' },
  { ...DEFAULT[2], title: 'Studio C' },
  { ...DEFAULT[3], title: 'Wohnung D' },
]);

test('R6-11: „nur Luxus“ blendet Unbekannte aus, sie sind getrennt zuschaltbar', { skip }, async () => {
  const f = [true, null, false].map(state => ({ rank: { luxury: { state } } }));
  assert.equal(R.filterListings(f, { lux: true }).length, 1);
  assert.equal(R.filterListings(f, { lux: true, luxUnknown: true }).length, 2);
  assert.equal(R.filterListings(f, { luxUnknown: true }).length, 3, 'ohne „nur Luxus“ wirkungslos');

  const { box, chrome } = await panel({ filters: { lux: true } }, MIXED);
  assert.deepEqual(names(box), ['Penthouse am Park']);
  const label = () => [...box().querySelectorAll('label')].find(l => /ohne Luxus-Befund/.test(l.textContent));
  label().querySelector('input').click();
  await until(() => names(box).length === 3);
  assert.ok(!names(box).includes('Zimmer B'), 'klar einfache bleiben draußen');
  assert.equal(chrome.data.filters.luxUnknown, true);
});

test('R6-12: ohne Befund steht eine graue Zeile, nur wenn nach Luxus gefragt ist', { skip }, async () => {
  const lines = box => [...box().querySelectorAll('.item.hotel')].filter(i => i.querySelector('.lux-unknown')).map(i => i.querySelector('.name').textContent);
  const on = await panel({ quick: { wishes: ['luxury'] } }, MIXED);
  assert.ok(lines(on.box).includes('Studio C'));
  assert.ok(!lines(on.box).includes('Penthouse am Park'));
  assert.ok(!lines(on.box).includes('Zimmer B'), 'klar einfach ist nicht „unbekannt“');
  assert.equal(on.box().querySelector('.lux-unknown').textContent, 'Nicht als Luxus erkennbar');
  const off = await panel({}, MIXED);
  assert.deepEqual(lines(off.box), []);
});

test('R6-13: Hotel, Boutique-Hotel und Aparthotel als eigene Art mit Sternen', () => {
  const h = (title, kind = 'Zimmer') => R.hotelInfo({ kind, title });
  assert.deepEqual(h('4-Sterne Hotel Mitte'), { type: 'hotel', stars: 4 });
  assert.deepEqual(h('Boutique-Hotel am See'), { type: 'boutique', stars: null });
  assert.deepEqual(h('Aparthotel Sol'), { type: 'apart', stars: null });
  assert.equal(h('Hotelzimmer mit Balkon').type, 'hotel');
  assert.equal(h('Schön', 'Hotel in Rom').type, 'hotel');
  for (const t of ['Studio nahe Hotel Arts', 'Flat near the hotel', 'Wohnung beim Hotel', 'Wohnung']) assert.equal(h(t), null, t);
  assert.equal(R.luxuryInfo({ kind: 'Wohnung', title: 'Aparthotel Sol' }).state, null, 'Hotel allein ist kein Luxus');
});

test('R6-13: die Karte nennt Art und Sterne', { skip }, async () => {
  const { box } = await panel({}, searchBody([{ ...DEFAULT[0], title: '4-Sterne Hotel Mitte' }, DEFAULT[1]]));
  assert.deepEqual([...box().querySelectorAll('.hotel-class')].map(e => e.textContent), ['🏨 Hotel · 4 Sterne laut Titel']);
});

test('R6-14: Sterne als Ziffer, Wort, „5*“ und Emoji; 4 und 5 verschieden gewichtet', () => {
  const n = t => R.titleStars(t)?.n ?? null;
  for (const t of ['5-Sterne Lage', 'Fünf-Sterne-Haus', '5* Suite', 'Hotel 5*', '⭐⭐⭐⭐⭐ Loft', '★★★★★', 'Five-star flat', '5 stars', 'cinq étoiles', '5 estrellas', '5 stelle', 'cinco estrelas']) assert.equal(n(t), 5, t);
  assert.equal(n('4-Sterne Hotel'), 4);
  assert.equal(n('Vier Sterne'), 4);
  assert.equal(n('⭐️⭐️⭐️⭐️'), 4);
  for (const t of ['4,95 ★', '95* sauber', '5-Sterne-Bewertungen', '5-star host', '5 Betten', '⭐ Top', '2-Sterne', '15 stars', '5 min zum Stern']) assert.equal(n(t), null, t);
  const lux = title => R.luxuryInfo({ kind: 'Wohnung', title });
  assert.equal(lux('Fünf-Sterne-Apartment').state, true);
  assert.equal(lux('4-Sterne Apartment').state, null);
  assert.ok(lux('4-Sterne Apartment').level > 0);
  assert.equal(lux('4* mit Pool').state, true);
});

test('R6-17: Luxus-Wunsch ohne Treffer wird gemeldet, nicht abgestraft', { skip }, async () => {
  const l = { kind: 'Wohnung', title: 'Studio' };
  assert.equal(R.scoreListing(l, { areas: [], wishes: ['luxury'] }).parts.wishes ?? null, null, 'kein Abzug für „unbekannt“');
  const none = await panel({ quick: { wishes: ['luxury'] } });
  assert.match(none.box().querySelector('.lux-noeffect').textContent, /wirkt hier kaum/);
  const some = await panel({ quick: { wishes: ['luxury'] } }, MIXED);
  assert.equal(some.box().querySelector('.lux-noeffect'), null);
  const off = await panel();
  assert.equal(off.box().querySelector('.lux-noeffect'), null);
});

const pic = n => `https://a0.muscache.com/im/pictures/${n}.jpg`;
const GALLERY = D.searchBody([DEFAULT[0]]).replace(/<img[^>]*>/, Array.from({ length: 8 }, (_, i) => `<img src="${pic(i)}">`).join(''))
  .replace('https://a0.muscache.com/111.jpg', pic(0));

test('R6-20: Galerie mit Pfeilen, Punkten, Pfeiltasten und Wischen; höchstens 6, je ein Foto geladen', { skip }, async () => {
  const { box, w, doc, root } = await panel({}, GALLERY);
  const ph = box().querySelector('.item .ph');
  assert.equal(ph.getAttribute('aria-roledescription'), 'Karussell');
  assert.match(ph.getAttribute('aria-label'), /^Fotos: /);
  const src = () => ph.querySelector('img').getAttribute('src');
  const live = () => ph.querySelector('.gallery-live').textContent;
  const on = () => [...ph.querySelectorAll('.dots span')].findIndex(d => d.classList.contains('on'));
  assert.equal(ph.querySelectorAll('.dots span').length, 6);
  assert.equal(live(), '', 'beim Aufbau keine Ansage');
  const [prev, next] = ph.querySelectorAll('button.nav');
  assert.match(prev.getAttribute('aria-label'), /^Vorheriges Foto: /);
  next.click();
  assert.equal(live(), 'Foto 2 von 6');
  assert.equal(on(), 1);
  assert.equal(ph.querySelectorAll('img').length, 1);
  assert.equal(ph.querySelector('img').getAttribute('alt'), '');
  const key = k => next.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  key('ArrowLeft'); key('ArrowLeft');
  assert.equal(live(), 'Foto 6 von 6', 'läuft um');
  const swipe = dx => {
    const shot = ph.querySelector('button.shot');
    const at = (type, x) => shot.dispatchEvent(new w.MouseEvent(type, { clientX: x, clientY: 0, bubbles: true, cancelable: true }));
    at('pointerdown', 100); at('pointerup', 100 + dx); at('click', 100 + dx);
  };
  swipe(-80);
  assert.equal(live(), 'Foto 1 von 6');
  assert.equal(doc.getElementById('sm-lightbox'), null, 'Wischen öffnet nichts');
  swipe(10);
  assert.ok(doc.getElementById('sm-lightbox'), 'Antippen öffnet die große Ansicht');
  shadow(doc, 'sm-lightbox').querySelector('.lb-close').click();
  next.click(); next.click();
  assert.match(src(), /\/2\.jpg/);
  ph.querySelector('button.shot').click();
  assert.equal(shadow(doc, 'sm-lightbox').querySelector('.lb-count').textContent, 'Foto 3 von 8', 'große Ansicht beginnt beim gezeigten Foto');
  assert.ok(root());
});

test('R6-20: mit nur einem Foto keine Galerie', { skip }, async () => {
  const { box } = await panel();
  assert.equal(box().querySelector('.ph button.nav'), null);
  assert.equal(box().querySelector('.ph').getAttribute('aria-roledescription'), null);
});
