// R5-169 bis R5-175: Plugin-Punkte (jsdom, selbst gebaute Seiten, kein echtes Airbnb).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, DEFAULT, shadow, until, sleep } = D;
test.after(D.closeAll);

const cardOf = (doc, id) => doc.querySelector(`[data-testid="card-container"] a[href*="/rooms/${id}"]`).parentElement;

test('R5-169: Karten nach Passt-Wert sortiert, Nein-Karten ausgeblendet, beides abschaltbar', { skip }, async () => {
  const chrome = chromeMock({ settings: { sortCards: true, hideUnfit: true }, 'l:222': { id: '222', vote: -1 } });
  const { doc } = makePage({ body: searchBody().replace('<main>', '<main style="display:grid">'), chrome });
  await until(() => doc.querySelector('[data-staymatch-badge]'));
  const orders = DEFAULT.map(c => +cardOf(doc, c.id).style.order);
  assert.ok(orders.every(o => o < 0) && new Set(orders).size === 4, String(orders));
  assert.equal(cardOf(doc, '222').style.display, 'none');
  assert.equal(Math.max(...orders), +cardOf(doc, '222').style.order, 'ausgeschlossen steht hinten');
  await chrome.storage.local.set({ settings: {} });
  await until(() => cardOf(doc, '222').style.display === '');
  assert.equal(cardOf(doc, '222').style.order, '');
  assert.equal(cardOf(doc, '222').firstElementChild.style.opacity, '0.45', 'ohne Ausblenden wird wieder abgedunkelt');
});

test('R5-170: Kurse fest, Budget wird in die Währung der Seite umgerechnet', { skip }, async () => {
  require('../extension/rank.js');
  const R = globalThis.StayMatchRank;
  assert.equal(R.convertCurrency(100, 'EUR', 'CHF'), 94);
  assert.equal(R.convertCurrency(94, 'CHF', '€'), 100);
  assert.equal(R.convertCurrency(100, '€', 'kr'), null, 'unbekannt: nicht raten');
  const { doc } = makePage({ body: searchBody().replace(/ €/g, ' CHF'), chrome: chromeMock({ quick: { budgetNight: 100, budgetCurrency: '€' } }) });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  assert.match(shadow(doc, 'sm-search').textContent, /Budget umgerechnet: 100 € ≈ 94 CHF/);
  assert.equal(shadow(doc, 'sm-search').querySelector('input[type="number"]').value, '94');
});

test('R5-171: Karte zeigt „Neu seit letzter Suche“ und „Preis gesunken“', { skip }, async () => {
  const chrome = chromeMock();
  const first = makePage({ body: searchBody(DEFAULT.slice(0, 3)), chrome });
  await until(() => chrome.data.visits && first.doc.querySelector('[data-staymatch-badge]'));
  assert.doesNotMatch(first.doc.body.textContent, /Neu seit letzter Suche|Preis gesunken/, 'erster Besuch: nichts');
  for (const v of Object.values(chrome.data.visits)) v.curAt -= 864e5; // der erste Besuch liegt einen Tag zurück
  const cards = DEFAULT.map(c => c.id === '111' ? { ...c, price: 500 } : c);
  const { doc } = makePage({ body: searchBody(cards), chrome });
  const badge = id => cardOf(doc, id).querySelector('[data-staymatch-badge]')?.textContent || '';
  await until(() => /Neu seit/.test(badge('444')));
  assert.match(badge('444'), /Neu seit letzter Suche/);
  assert.match(badge('111'), /↓ Preis gesunken \(vorher 600 €\)/);
  assert.doesNotMatch(badge('222'), /Neu seit|gesunken/);
});

test('R5-172: Entfernung zur Kartenmitte und Passt-Wert auf der Unterkunftsseite auch ab Platz 11', { skip }, async () => {
  const url = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4&ne_lat=41.42&sw_lat=41.40&ne_lng=2.16&sw_lng=2.16';
  const chrome = chromeMock();
  const { doc } = makePage({ body: searchBody(), url, chrome });
  await until(() => chrome.data.lastSearch && shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  assert.match(shadow(doc, 'sm-search').textContent, /1,1 km von der Mitte deiner Karte/);
  const last = chrome.data.lastSearch;
  assert.equal(last.scores.length, last.order.length);
  assert.deepEqual(last.centre, { lat: 41.41, lon: 2.16 });

  const room = makePage({ body: '<h1>Loft</h1>', url: 'https://www.airbnb.de/rooms/999', chrome: chromeMock({ lastSearch: { order: ['1', '999'], scores: [90, 63], top: [], centre: null } }) });
  await until(() => /Passt-Wert 63\/100/.test(shadow(room.doc, 'sm-room')?.textContent || ''));
  assert.match(shadow(room.doc, 'sm-room').textContent, /Passt-Wert 63\/100/);
});

const fs = require('node:fs'), path = require('node:path');
function popup(chrome) {
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' });
  const w = dom.window; w.chrome = chrome; D.track(w);
  for (const f of ['core.js', 'parse.js', 'rank.js', 'import.js', 'popup.js']) w.eval(D.src(f));
  return w;
}

test('R5-173: zwei Merkzettel-Einträge vergleichen, Lageskizze folgt dem Etikett-Filter', { skip }, async () => {
  const item = (id, extra) => ({ id, title: 'Loft ' + id, vote: 1, pricePerNight: 100 + +id, currency: '€', url: 'https://www.airbnb.de/rooms/' + id, lat: 41.4 + +id / 1000, lon: 2.16, ...extra });
  const w = popup(chromeMock({ 'l:1': item('1', { tags: ['Meer'] }), 'l:2': item('2') }));
  const $ = id => w.document.getElementById(id);
  await until(() => $('list').children.length);
  assert.equal($('likedTools').hidden, true, 'nur im Reiter „Gefällt mir“');
  $('tab-liked').click();
  assert.equal($('likedTools').querySelectorAll('svg circle').length, 2);
  for (const [n, id] of [[0, '1'], [1, '2']]) { const s = $('cmp' + n); s.value = id; s.dispatchEvent(new w.Event('change')); }
  assert.match($('likedTools').querySelector('table').textContent, /101 €.*102 €/);
  $('tagFilter').value = 'Meer'; $('tagFilter').dispatchEvent(new w.Event('change'));
  assert.equal($('likedTools').querySelectorAll('svg circle').length, 1);
});

test('R5-174: Suchseite zählt Lücken, „Seite prüfen“ zeigt Ampel und warnt bei Einbruch', { skip }, async () => {
  const chrome = chromeMock();
  makePage({ body: searchBody(DEFAULT.map((c, i) => ({ ...c, rating: i < 3 ? '' : c.rating }))), chrome });
  await until(() => chrome.data.parserHealth);
  const day = Object.values(chrome.data.parserHealth.days)[0];
  assert.equal(day.n, 4); assert.equal(day.stars, 3); assert.equal(day.price, 0);
  chrome.data.parserHealth.days = { '2026-01-01': { n: 40, price: 0, stars: 2, beds: 0, coords: 0 }, '2026-01-02': { n: 20, price: 18, stars: 1, beds: 0, coords: 0 } };
  const w = popup(chrome), $ = id => w.document.getElementById(id);
  await until(() => $('list').children.length);
  $('checkPage').click();
  await until(() => $('checkOut').textContent);
  assert.match($('checkOut').textContent, /Preis: 4 von 4 gelesen \(gut\)/);
  assert.match($('checkOut').textContent, /Sterne: 1 von 4 gelesen \(fehlt meist\)/);
  assert.match($('checkOut').querySelector('[role="alert"]').textContent, /als sonst: Preis\./);
});

test('R5-175: Mini-Leiste, Gründe, Dealbreaker und Zweite Chance', { skip }, async () => {
  const chrome = chromeMock({ quick: { wishes: ['trusted'], must: ['trusted'] }, 'l:222': { id: '222', title: 'Alt', vote: -1, voteAt: Date.now() - 20 * 864e5 }, 'l:333': { id: '333', title: 'Frisch', vote: -1, voteAt: Date.now() } });
  const { doc } = makePage({ body: searchBody(), chrome });
  const box = () => shadow(doc, 'sm-search')?.querySelector('.box');
  await until(() => box()?.querySelector('.mini'));
  assert.match(box().querySelector('.mini').textContent, /^Top 1: \d+ · \d+ € \/?|^Top 1: \d+ · .*\/Pers\./);
  assert.match(box().textContent, /ausgeschlossen, weil: .*von dir abgelehnt \(2\)/);
  assert.match(box().textContent, /Dealbreaker „/);
  assert.match(box().textContent, /Zweite Chance \(1\)/);
  const back = [...box().querySelectorAll('button')].find(b => b.textContent === 'Wieder zulassen');
  back.click();
  await until(() => chrome.data['l:222'].vote === 0 && !/Zweite Chance/.test(box().textContent));
  assert.doesNotMatch(box().textContent, /Zweite Chance/);
  const cb = box().querySelector('[role="group"] input[type="checkbox"]');
  cb.checked = false; cb.dispatchEvent(new doc.defaultView.Event('change'));
  await until(() => !/Dealbreaker „/.test(box().textContent));
  assert.deepEqual(chrome.data.quick.must, []);
});

test('Backlog 559: Popup-Links behalten Datum und Gäste, ohne Such-ID und Kartenausschnitt', { skip }, async () => {
  const url = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=4&search_id=abc&ne_lat=41.42';
  const chrome = chromeMock();
  makePage({ body: searchBody(), url, chrome });
  await until(() => chrome.data.lastSearch?.top.length);
  for (const l of chrome.data.lastSearch.top) assert.equal(l.url, `https://www.airbnb.de/rooms/${l.id}?check_in=2026-05-01&check_out=2026-05-05&adults=4`);
});
