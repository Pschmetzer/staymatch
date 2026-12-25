// R6-82 bis R6-91: Barrierefreiheit im Panel und Parser-Lücken.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

const ROOM_URL = 'https://www.airbnb.de/rooms/111?checkin=2026-05-01&checkout=2026-05-05&adults=2';
const roomPage = (opts = {}) => makePage({ url: ROOM_URL, body: '<main><h1>Wohnung</h1></main>', ...opts });
const search = async (opts = {}) => {
  const page = makePage({ body: searchBody(), ...opts });
  page.box = await until(() => shadow(page.doc, 'sm-search')?.querySelector('.box'));
  return page;
};

test('R6-82: Warnzeichen wird nicht vorgelesen, „Warnung:“ steht für den Screenreader da', { skip }, async () => {
  const cards = [{ id: '111', price: 600 }]; // ohne Note („Neu“): Warnung
  const { box } = await search({ body: searchBody(cards) });
  const li = box.querySelector('li.warn');
  assert.ok(li, 'keine Warnung in der Karte');
  assert.equal(li.querySelector('[aria-hidden="true"]').textContent.trim(), '⚠️');
  assert.equal(li.querySelector('.sr').textContent, 'Warnung: ');
  // nirgends ein Warnzeichen außerhalb eines versteckten Elements
  const walk = box.ownerDocument.createTreeWalker(box, 4);
  for (let n; (n = walk.nextNode());) if (n.textContent.includes('⚠') && n.parentElement.tagName !== 'STYLE') assert.ok(n.parentElement.closest('[aria-hidden="true"]'), n.textContent);
});

test('R6-83: Notizfeld hat eine sichtbare Beschriftung und einen verknüpften Hilfetext', { skip }, async () => {
  const { doc } = roomPage();
  const note = await until(() => shadow(doc, 'sm-room')?.querySelector('textarea'));
  const root = shadow(doc, 'sm-room');
  assert.equal(root.querySelector(`label[for="${note.id}"]`).textContent, 'Notiz');
  assert.match(root.querySelector('#' + note.getAttribute('aria-describedby')).textContent, /nur auf diesem Gerät/);
});

test('R6-84: das Panel-CSS schaltet bei „weniger Bewegung“ Animationen ab', () => {
  assert.match(D.src('content-common.js'), /prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ animation: none !important; transition: none !important; scroll-behavior: auto !important;/);
});

test('R6-85: jeder Knopf mit Tastenkürzel nennt es in aria-keyshortcuts', { skip }, async () => {
  const keys = box => [...box.querySelectorAll('button[aria-keyshortcuts]')].map(b => b.getAttribute('aria-keyshortcuts').slice(-1)).sort().join('');
  const { box } = await search();
  assert.equal(keys(box), 'DKMV');
  const { doc } = roomPage();
  const room = await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
  assert.equal(keys(room), 'DLMN');
});

test('R6-86: Schließen gibt den Fokus an das zuletzt benutzte Element der Seite zurück', { skip }, async () => {
  const { doc, w } = await search();
  const link = doc.querySelector('main a[href*="/rooms/"]');
  link.focus();
  const close = [...shadow(doc, 'sm-search').querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Schließen');
  close.focus();
  assert.notEqual(w.document.activeElement, link);
  close.click();
  assert.equal(doc.getElementById('sm-search'), null);
  assert.equal(doc.activeElement, link);
});

const P = require('../extension/parse.js') && globalThis.StayMatchParse;

test('R6-87: weitere Währungen werden mit Betrag gelesen', () => {
  for (const [line, amount, cur] of [['AED 450', 450, 'AED'], ['฿2,500', 2500, '฿'], ['THB 2,500', 2500, 'THB'], ['₩120,000', 120000, '₩'], ['₺1.500', 1500, '₺'], ['₪ 600', 600, '₪'],
    ['₫1.200.000', 1200000, '₫'], ['₱3,400', 3400, '₱'], ['PHP 3,400', 3400, 'PHP'], ['Rp1.250.000', 1250000, 'Rp'], ['ZAR 1 200', 1200, 'ZAR'], ['S$180', 180, 'S$'], ['1.500 MAD', 1500, 'MAD']]) {
    assert.deepEqual([P.num(line), P.currency(line)], [amount, cur], line);
  }
  assert.equal(P.currency('ALL INCLUSIVE'), null);
});

test('R6-88: Schweizer Tausenderzeichen', () => {
  for (const [line, amount] of [['CHF 1’234', 1234], ["CHF 1'234", 1234], ['1’234.50 CHF', 1234.5], ['CHF 12’345 Gesamtpreis', 12345]]) assert.equal(P.num(line), amount, line);
  assert.equal(P.priceOf('CHF 1’500 CHF 1’234').amount, 1234);
  assert.equal(P.bookPrice('CHF 1’234 pro Nacht').night, 1234);
  assert.equal(P.rating('4,9 (1’234)').count, 1234);
  assert.equal(P.rating("4,9 · 1'234 Bewertungen").count, 1234);
});

test('R6-89: „kr“ wird aus der Domain zu SEK, NOK oder DKK', { skip }, () => {
  for (const [host, cur] of [['se', 'SEK'], ['no', 'NOK'], ['dk', 'DKK'], ['de', 'kr']]) {
    const { w } = makePage({ url: `https://www.airbnb.${host}/s/x/homes`, scripts: ['core.js', 'parse.js'] });
    const Q = w.StayMatchParse;
    assert.equal(Q.priceOf('1 200 kr').currency, cur, host);
    assert.equal(Q.priceOf('1 500 kr 1 200 kr').currency, cur, host);
    assert.equal(Q.currency('1 200 kr'), cur, host);
    assert.equal(Q.bookPrice('1 200 kr per night').currency, cur, host);
  }
});

test('R6-90: avgRatingA11yLabel ist der Rückfall, wenn avgRatingLocalized scheitert', { skip }, () => {
  const { w } = makePage({ scripts: ['core.js', 'parse.js'] });
  const result = (localized, label) => ({ demandStayListing: { id: Buffer.from('DemandStayListing:7').toString('base64') }, avgRatingLocalized: localized, avgRatingA11yLabel: label });
  const read = (localized, label) => {
    w.document.body.innerHTML = `<script id="data-deferred-state-0" type="application/json">${JSON.stringify({ staysSearch: { results: { searchResults: [result(localized, label)] } } })}</script>`;
    return w.StayMatchParse.parseSearch(w.document)[0];
  };
  assert.deepEqual([read(undefined, '4.92 out of 5 average rating, 120 reviews').rating, read(undefined, '4.92 out of 5 average rating, 120 reviews').reviewCount], [4.92, 120]);
  assert.equal(read('4,8 (30)', '4.92 out of 5 average rating, 120 reviews').rating, 4.8);
  assert.equal(read('Neu', 'New place to stay').rating, null);
});

test('R6-91: die Anzahl der Bewertungen kommt aus dem aria-label, nicht die Skala „5“', { skip }, () => {
  const { w } = makePage({ scripts: ['core.js', 'parse.js'] });
  const P2 = w.StayMatchParse;
  for (const [label, count] of [['4,92 von 5 Sternen, 210 Bewertungen', 210], ['Rated 4.92 out of 5 from 1,234 reviews', 1234], ['4,92 sur 5, 87 commentaires', 87],
    ['4,9 von 5 · 1’234 Bewertungen', 1234], ['4.9 out of 5, 12 verified reviews', 12], ['4,92 von 5 Sternen', null], ['Bewertung 4,92 von 5', null]]) assert.equal(P2.ratingFromLabel(label).count, count, label);
  w.document.body.innerHTML = '<div data-testid="card-container"><a href="/rooms/7">x</a><div>Wohnung</div><span role="img" aria-label="4,92 von 5 Sternen, 210 Bewertungen"></span></div>';
  const [card] = P2.fromCards(w.document);
  assert.deepEqual([card.rating, card.reviewCount], [4.92, 210]);
});
