// Backlog R6-102 bis R6-111 (Parser). DOM-Tests auf selbst gebauten Seiten, nicht auf echtem Airbnb.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/core.js');
const P = (require('../extension/parse.js'), globalThis.StayMatchParse);
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, shadow, until, statePage, cardHtml } = D;
test.after(D.closeAll);

test('R6-103: leere Suche zeigt einen Hinweis ohne „Fehler melden“', { skip }, async () => {
  const chrome = chromeMock();
  const { doc } = makePage({ body: statePage([]) + '<main></main>', chrome });
  const box = await until(() => shadow(doc, 'sm-error')?.querySelector('.box'));
  assert.match(box.textContent, /Deine Suche hat keine Treffer/);
  assert.equal(box.querySelector('a.btn'), null);
  assert.doesNotMatch(box.textContent, /nicht verstanden|Fehler melden/);
  assert.equal(chrome.data.pageStatus.empty, true);
});

test('R6-103: keine Daten oder Links zu Unterkünften bleiben ein Fehler', { skip }, async () => {
  for (const body of ['<main></main>', statePage([]) + '<main><a href="/rooms/123">A</a></main>']) {
    const { doc } = makePage({ body, chrome: chromeMock() });
    const box = await until(() => shadow(doc, 'sm-error')?.querySelector('.box'));
    assert.match(box.textContent, /nicht \(mehr\)|Ich verstehe diese Seite nicht/);
  }
});

test('R6-104: Erlebnisse und Services werden nicht als Unterkunftssuche gelesen', { skip }, async () => {
  for (const tab of ['experiences', 'services']) {
    const { doc, w, api } = makePage({ url: `https://www.airbnb.de/s/Barcelona/${tab}?adults=2`, body: '<main></main>', chrome: chromeMock() });
    await D.sleep(150);
    assert.equal(doc.getElementById('sm-error'), null, tab);
    assert.equal(doc.getElementById('sm-search'), null, tab);
    const isList = w.StayMatchContent.isList;
    for (const p of ['/s/homes', '/s/Barcelona/homes', '/s/Services--Land/homes', '/wishlists/123']) assert.ok(isList(p), p);
    for (const p of [`/s/${tab}`, `/s/Barcelona--Spanien/${tab}/`]) assert.ok(!isList(p), p);
    assert.ok(api);
  }
});

test('R6-104: Wechsel vom Reiter Unterkünfte zu Erlebnissen räumt das Panel weg', { skip }, async () => {
  const { doc, w, api } = makePage({ body: D.searchBody(), chrome: chromeMock() });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
  w.history.pushState({}, '', '/s/Barcelona/experiences');
  api.route();
  assert.equal(doc.getElementById('sm-search'), null);
});

test('R6-105: /luxury/listing/ID gilt als Unterkunft', () => {
  assert.equal('/luxury/listing/987'.match(P.ROOM_RE)?.[1], '987');
  assert.equal('/rooms/plus/55'.match(P.ROOM_RE)?.[1], '55');
  assert.equal('/luxury/987'.match(P.ROOM_RE), null);
});

test('R6-105: Karten mit Luxe-Link werden gelesen und bekommen eine Plakette', { skip }, async () => {
  const body = '<main>' + D.DEFAULT.map(c => cardHtml(c).replace(`/rooms/${c.id}`, `/luxury/listing/${c.id}`)).join('') + '</main>';
  const { doc } = makePage({ body, chrome: chromeMock() });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
  assert.equal(doc.querySelectorAll('[data-staymatch-badge]').length, 4);
});

test('R6-105: auf der Luxe-Seite erscheint das Unterkunfts-Panel', { skip }, async () => {
  const { doc } = makePage({ url: 'https://www.airbnb.de/luxury/listing/987', body: '<main><h1>Villa</h1></main>', chrome: chromeMock() });
  assert.ok(await until(() => shadow(doc, 'sm-room')?.querySelector('.box')));
});

test('R6-106: unveränderte Karten rufen innerText nicht erneut auf, geänderte schon', { skip }, () => {
  const { w, doc } = makePage({ body: '<main>' + D.DEFAULT.map(cardHtml).join('') + '</main>', chrome: chromeMock(), scripts: ['core.js', 'parse.js'] });
  let calls = 0;
  const get = Object.getOwnPropertyDescriptor(w.HTMLElement.prototype, 'innerText').get;
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { calls++; return get.call(this); }, configurable: true });
  const first = w.StayMatchParse.fromCards(doc);
  assert.ok(calls > 0);
  calls = 0;
  assert.equal(JSON.stringify(w.StayMatchParse.fromCards(doc)), JSON.stringify(first));
  assert.equal(calls, 0);
  doc.querySelector('[data-testid="price-availability-row"]').textContent = '999 € Gesamtpreis';
  assert.equal(w.StayMatchParse.fromCards(doc)[0].totalPrice, 999);
  assert.ok(calls > 0 && calls <= 3, 'nur die geänderte Karte: ' + calls);
});

test('R6-108: Preiszeile sagt, ob Gebühren und Steuern enthalten sind', () => {
  const f = line => P.priceFields(line, P.priceOf(line), '€').feesIncluded;
  for (const l of ['480 € Gesamtpreis zzgl. Steuern', '$480 total before taxes', '480 € inkl. Gebühren, zzgl. Steuern', '$90 night, taxes not included']) assert.equal(f(l), false, l);
  for (const l of ['480 € Gesamtpreis inkl. Gebühren', '480 € inklusive aller Gebühren', '$480 total, includes all fees', '480 € taxes et frais compris']) assert.equal(f(l), true, l);
  for (const l of ['480 € Gesamtpreis', '120 € pro Nacht']) assert.equal(f(l), undefined, l);
});

test('R6-108: Nettopreis gilt nicht als „im Budget“, über dem Budget bleibt er Warnung', () => {
  require('../extension/rank.js');
  const R = globalThis.StayMatchRank;
  const base = { id: '1', title: 'A', kind: 'Wohnung', totalPrice: 400, currency: '€', isTotal: true, rating: 4.8, reviewCount: 50 };
  const ctx = { nights: 4, budget: 500, budgetCurrency: '€', people: 1, areas: [], known: new Map(), seen: new Set(), disliked: new Set() };
  const run = l => R.rankListings([l], ctx)[0].rank;
  assert.ok(run(base).parts.price >= 0.75);
  const net = run({ ...base, feesIncluded: false });
  assert.equal(net.parts.price, null);
  assert.ok(net.warn.some(w => /nicht sicher im Budget/.test(w)));
  const over = run({ ...base, totalPrice: 900, feesIncluded: false });
  assert.ok(over.parts.price < 0.75);
  assert.ok(over.warn.some(w => /Endpreis ist höher/.test(w)));
});

test('R6-110: Ausstattung unter „Nicht verfügbar“ zählt nicht', () => {
  for (const text of ['WLAN\nKüche\nNicht verfügbar\nKlimaanlage\nPool', 'WLAN\nKüche\nNot included\nAir conditioning\nPool', 'WLAN\nKüche\nNicht verfügbar: Heizung, Klimaanlage, Pool']) {
    const a = P.amenities(text);
    assert.deepEqual([a.wifi, a.kitchen, a.ac, a.pool], [true, true, false, false], text);
    assert.deepEqual(P.luxuryAmenities('Sauna\n' + text + '\nJacuzzi'), ['sauna']);
  }
  assert.equal(P.amenities('Klimaanlage\nPool nicht verfügbar im Winter\nWLAN').wifi, true);
});

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inDays = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
async function roomWithDeadline(left, lang = 'de') {
  const u = inDays(left), until = `${u.getDate()}.${u.getMonth() + 1}.${u.getFullYear()}`;
  const url = `https://www.airbnb.de/rooms/42?checkin=${iso(inDays(left + 10))}&checkout=${iso(inDays(left + 14))}`;
  const body = `<main><h1>Haus</h1><div data-section-id="CANCELLATION_POLICY_DEFAULT">${lang === 'de' ? 'Kostenlos stornierbar bis' : 'Free cancellation before'} ${until}.</div></main>`;
  const { doc } = makePage({ url, body, chrome: chromeMock(), lang });
  return (await until_(() => shadow(doc, 'sm-room')?.querySelector('.box'))).textContent;
}
const until_ = D.until;

test('R6-111: Frist als Tage vor Anreise, Warnung unter 7 Tagen', { skip }, async () => {
  const soon = await roomWithDeadline(3);
  assert.match(soon, /\(10 Tage vor Anreise\)/);
  assert.match(soon, /Nur noch 3 Tage kostenlos stornierbar/);
  assert.match(await roomWithDeadline(0), /Stornierung endet heute/);
  assert.match(await roomWithDeadline(1, 'en'), /Only 1 day left to cancel for free/);
  const later = await roomWithDeadline(30);
  assert.match(later, /10 Tage vor Anreise/);
  assert.doesNotMatch(later, /Nur noch|endet heute/);
});
