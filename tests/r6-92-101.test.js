// Runde 6, R6-92 bis R6-101: Parser (synthetische Seiten, nichts von Airbnb kopiert).
const test = require('node:test');
const assert = require('node:assert/strict');
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch {}
const skip = !JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
require('../extension/parse.js');
require('../extension/rank.js');
const P = globalThis.StayMatchParse, R = globalThis.StayMatchRank;

test('R6-92: „in der Nähe von“, „near“, „près de“ gehören nicht zum Ort', () => {
  for (const [title, place] of [
    ['Villa in der Nähe von Rom', 'Rom'], ['Haus Nähe Wien', 'Wien'], ['Ferienhaus in der Nähe des Gardasees', 'Gardasees'],
    ['Villa near Rome', 'Rome'], ['Loft near the Colosseum', 'Colosseum'], ['Maison près de Lyon', 'Lyon'], ['Casa cerca de Málaga', 'Málaga'],
    ['Zimmer in der Altstadt', 'Altstadt'], ['Kamer in Den Haag', 'Den Haag'], ['Piso en La Latina', 'La Latina'],
  ]) assert.equal(P.localityFromTitle(title), place, title);
});

test('R6-93: nach „bei“ nur ein Ort, keine Gastgeber', () => {
  for (const [title, place] of [
    ['Zimmer bei Anna in Berlin', 'Berlin'], ['Zimmer bei Familie Müller', null], ['Zimmer in Berlin bei Familie Müller', 'Berlin'],
    ['Privatzimmer bei Anna', null], ['Wohnung bei Frau Huber', null], ['Ferienwohnung bei uns', null], ['Ferienwohnung bei Salzburg', 'Salzburg'],
  ]) assert.equal(P.localityFromTitle(title), place, title);
});

test('R6-94: Höchstzahl an Gästen wird gelesen und begrenzt die Betten-Wertung', () => {
  for (const [line, n] of [['4 Gäste · 2 Schlafzimmer · 3 Betten', 4], ['1 guest', 1], ['Bis zu 6 Gäste', 6], ['16+ guests', 16], ['8 voyageurs', 8]])
    assert.equal(P.detailsExt([line]).maxGuests, n, line);
  for (const line of ['Von 30 Gästen geliebt', '12 guest reviews', 'Loved by 40 guests', 'Gäste-Favorit'])
    assert.equal(P.detailsExt([line]).maxGuests, undefined, line);
  assert.equal(R.bedScore({ beds: 6, maxGuests: 4 }, 6), 0.25);
  assert.equal(R.bedScore({ beds: null, maxGuests: 6 }, 5), 1);
  assert.equal(R.bedScore({ beds: null, maxGuests: 6 }, 5, true), null);
  assert.equal(R.bedScore({ beds: 1, maxGuests: 6 }, 5), 0.25);
  const r = R.scoreListing({ id: '1', title: 'A', maxGuests: 4, beds: null, rating: 4.8, reviewCount: 50 }, { people: 6 });
  assert.match(r.warn.join(' | '), /max\. 4 Gäste für 6/);
});

test('R6-95: „Studio“ heißt 0 Schlafzimmer', () => {
  for (const lines of [['Studio', '1 Bett'], ['2 Gäste · Studio · 1 Bett · 1 Bad'], ['Studio in Rom'], ['Ganzes Studio'], ['Studio-Apartment in Wien'], ['Monolocale a Roma']])
    assert.equal(P.details(lines).bedrooms, 0, lines.join());
  for (const lines of [['Fitness-Studio im Haus'], ['Studio Ghibli Loft'], ['Wohnung in Rom']])
    assert.equal(P.details(lines).bedrooms, null, lines.join());
  assert.equal(P.details(['Studio in Rom', '1 Schlafzimmer']).bedrooms, 1);
  const warn = people => R.scoreListing({ id: '1', title: 'A', bedrooms: 0, beds: null, rating: 4.8, reviewCount: 50 }, { people }).warn.join(' | ');
  assert.match(warn(4), /Studio ohne eigenes Schlafzimmer für 4/);
  assert.doesNotMatch(warn(2), /Schlafzimmer/);
});

test('R6-96: Gäste-Favorit in weiteren Sprachen', () => {
  for (const text of ['Gästfavorit', 'Gæstefavorit', 'Gjestefavoritt', 'Vieraiden suosikki', 'Oblíbené u hostů', 'Misafirlerin favorisi', 'Αγαπημένο των επισκεπτών', 'Ulubione wśród gości'])
    assert.equal(P.normBadge({ text }), 'Gäste-Favorit', text);
});

// Karte als Attrappe: nur das, was fromCards liest
const fakeCard = (lines, extra = {}) => ({
  innerText: lines.join('\n'),
  querySelector: sel => (sel.startsWith('a[') ? { getAttribute: () => '/rooms/1' } : extra[sel] || null),
  querySelectorAll: sel => extra[sel] || [],
});
const fakeDoc = cards => ({ querySelectorAll: sel => (sel === '[data-testid="card-container"]' ? cards : []), getElementById: () => null });
const badgesOf = (lines, extra) => [...P.fromCards(fakeDoc([fakeCard(lines, extra)]))[0].badges];

test('R6-97: Titel wie „Superhost-Apartment“ erzeugen keine Plakette', () => {
  assert.deepEqual(badgesOf(['Wohnung in Rom', 'Superhost-Apartment', 'Nahe Gäste-Favorit-Café', '100 € pro Nacht']), []);
  assert.deepEqual(badgesOf(['Gäste-Favorit', 'Superhost · Privat', '100 € pro Nacht']), ['Gäste-Favorit', 'Superhost']);
  assert.deepEqual(badgesOf(['Wohnung in Rom'], { '[data-testid*="badge"]': [{ innerText: 'Superhost seit 2019' }] }), ['Superhost']);
});

test('R6-98: nur Bilder von Airbnbs Bild-Server', () => {
  for (const u of ['https://a0.muscache.com/im/pictures/x.jpg?im_w=720', 'https://muscache.com/x.jpg']) assert.equal(P.safeImage(u), u);
  for (const u of ['https://ads.example/x.jpg', 'https://muscache.com.evil.example/x.jpg', 'https://evil.example/?u=https://a0.muscache.com/x.jpg', 'http://a0.muscache.com/x.jpg', 'data:image/png;base64,x'])
    assert.equal(P.safeImage(u), null, u);
});

test('R6-99: fehlen die bekannten Kennungen, greifen die Ersatz-Selektoren', { skip }, () => {
  const win = new JSDOM(`<nav><ol><li itemprop="itemListElement">Start</li></ol></nav>
    <div itemprop="itemListElement"><a href="/rooms/9">x</a><div id="title_9">Loft in Rom</div><div id="subtitle_9">Casa Sole</div><div data-testid="price-item">90 € pro Nacht</div></div>`).window;
  Object.defineProperty(win.HTMLElement.prototype, 'innerText', { get() { return [...this.childNodes].map(n => n.textContent.trim()).filter(Boolean).join('\n'); }, configurable: true });
  const doc = win.document;
  assert.equal(P.cardNodes(doc).length, 1);
  const [l] = P.fromCards(doc);
  assert.deepEqual([l.id, l.kind, l.title, l.locality, l.totalPrice], ['9', 'Loft in Rom', 'Casa Sole', 'Rom', 90]);
});

test('R6-100: diagnose zählt je Feld, in wie vielen Karten es gelesen wird', () => {
  const el = text => ({ innerText: text });
  const cards = [
    fakeCard(['4,9 (12)'], { '[data-testid="price-availability-row"]': el('90 €'), '[data-testid="listing-card-title"]': el('Loft in Rom') }),
    fakeCard(['nichts'], { '[data-testid="listing-card-name"]': el('Casa') }),
  ];
  const d = P.diagnose(fakeDoc(cards));
  assert.deepEqual({ ...d.fields }, { price: 1, title: 1, name: 1, stars: 1 });
  assert.equal(P.diagnose(fakeDoc([])).fields, undefined);
});

test('R6-101: roomDiagnose nennt fehlende Abschnitte', { skip }, () => {
  const win = new JSDOM('<div data-section-id="DESCRIPTION_DEFAULT">Text</div><div data-section-id="AMENITIES_DEFAULT"> </div>').window;
  Object.defineProperty(win.HTMLElement.prototype, 'innerText', { get() { return this.textContent; }, configurable: true });
  assert.deepEqual(P.roomDiagnose(win.document).missing, ['amenities', 'reviews']);
});

test('R6-101: das Panel der Unterkunft nennt nicht lesbare Abschnitte', { skip }, async t => {
  const D = require('./helpers/dom.js');
  t.after(D.closeAll);
  const page = body => D.makePage({ url: 'https://www.airbnb.de/rooms/1', body: `<h1>Loft</h1>${body}` });
  const panelText = async ({ doc }) => (await D.until(() => D.shadow(doc, 'sm-room')?.textContent || null)) || '';
  const bare = await page('');
  assert.match(await panelText(bare), /Bewertungs-Hinweise nicht lesbar: Beschreibung, Ausstattung\./);
  const full = await page('<div data-section-id="DESCRIPTION_DEFAULT">Ruhig</div><div data-section-id="AMENITIES_DEFAULT">WLAN</div>');
  assert.doesNotMatch(await panelText(full), /nicht lesbar/);
});
