// R6-52 bis R6-61: Suchpanel (Kopieren, Links, Tasten, 👍/👎, Gruppierung, Hinweise, Budget, Gäste, Preis).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until, sleep } = D;
test.after(D.closeAll);

const BASE = 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=2';
async function open(store = {}, url = BASE, extra = {}) {
  const page = makePage({ body: searchBody(), chrome: chromeMock(store), url, ...extra });
  const box = () => shadow(page.doc, 'sm-search')?.querySelector('.box');
  assert.ok(await until(box), 'Panel fehlt');
  return { ...page, box, btn: text => [...box().querySelectorAll('button')].find(b => b.textContent.includes(text)) };
}
async function copy(p) {
  let copied = null;
  Object.defineProperty(p.w.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } }, configurable: true });
  p.btn('kopieren').click();
  await until(() => copied);
  return copied;
}

test('R6-52: Kopiertext nennt das Budget pro Nacht im Direkt-Modus', { skip }, async () => {
  const p = await open({ quick: { budgetNight: 120, budgetCurrency: '€', wishes: [] } });
  assert.match(await copy(p), /Budget 120 €\/Nacht/);
});

test('R6-53: Links tragen nur Reisedaten und Gäste', { skip }, async () => {
  const p = await open({}, BASE + '&children=1&infants=1&pets=1&federated_search_id=abc&search_mode=regular_search&ne_lat=1');
  const want = '?check_in=2026-05-01&check_out=2026-05-05&adults=2&children=1&infants=1&pets=1';
  const links = [...p.box().querySelectorAll('.item a.name')];
  assert.equal(links.length, 3);
  for (const a of links) assert.equal(new URL(a.href).search, want);
  const copied = await copy(p);
  assert.ok(copied.includes('/rooms/111' + want));
  assert.doesNotMatch(copied, /federated_search_id|search_mode|ne_lat/);
});

test('R6-54: Alt+Shift+1/2/3 öffnet Platz 1 bis 3 in neuem Tab, nicht aus Eingabefeldern', { skip }, async () => {
  const p = await open();
  const opened = [];
  p.w.open = (...a) => { opened.push(a); return null; };
  const press = (target, code) => target.dispatchEvent(new p.w.KeyboardEvent('keydown', { code, altKey: true, shiftKey: true, bubbles: true, composed: true }));
  const names = [...p.box().querySelectorAll('.item a.name')];
  press(p.doc.body, 'Digit2');
  press(p.doc.body, 'Digit3');
  assert.deepEqual(opened.map(a => a[0]), [names[1].href, names[2].href]);
  assert.deepEqual(opened[0].slice(1), ['_blank', 'noopener']);
  const input = p.doc.createElement('input'); p.doc.body.append(input);
  press(input, 'Digit1');
  assert.equal(opened.length, 2);
});

test('R6-55: 👎 im Panel speichert mit Suchdaten, blendet sofort aus und lässt sich zurücknehmen', { skip }, async () => {
  const p = await open();
  const names = () => [...p.box().querySelectorAll('.item a.name')].map(a => a.textContent);
  const first = names()[0];
  const id = p.box().querySelector('[data-vote]').getAttribute('data-vote').split(':')[0];
  p.box().querySelector(`[data-vote="${id}:-1"]`).click();
  await until(() => !names().includes(first) && p.box().querySelector('[data-undo]'));
  const saved = p.chrome.data['l:' + id];
  assert.equal(saved.vote, -1);
  assert.equal(saved.title, first);
  assert.equal(saved.visits, 0);
  assert.ok(saved.pricePerNight > 0 && saved.currency === '€' && saved.rating > 0);
  p.box().querySelector('[data-undo]').click();
  await until(() => names().includes(first));
  assert.equal(p.chrome.data['l:' + id].vote, 0);
  assert.ok(!p.box().textContent.includes('schon angesehen'), 'nur bewertet ist nicht angesehen');
});

test('R6-55: 👍 bleibt gedrückt und überschreibt Daten der Unterkunftsseite nicht', { skip }, async () => {
  const p = await open({ 'l:111': { id: '111', schema: 2, visits: 1, lastSeen: 1, title: 'Von der Unterkunftsseite' } });
  p.box().querySelector('[data-vote="111:1"]').click();
  await until(() => p.box().querySelector('[data-vote="111:1"][aria-pressed="true"]'));
  assert.equal(p.chrome.data['l:111'].title, 'Von der Unterkunftsseite');
  assert.equal(p.chrome.data['l:111'].vote, 1);
  assert.equal(p.chrome.data['l:111'].visitAt, 1, 'eine Stimme im Panel ist kein neuer Besuch');
});

test('R6-56: Wünsche und Filter stecken eingeklappt in einem details mit Zähler und bleiben nach dem Klick offen', { skip }, async () => {
  const p = await open({ quick: { wishes: ['whole', 'wifi'] }, filters: { rating: true } });
  const det = () => [...p.box().querySelectorAll('details')].find(d => /^Wünsche & Filter/.test(d.querySelector('summary').textContent));
  assert.equal(det().querySelector('summary').textContent, 'Wünsche & Filter · 3 aktiv');
  assert.equal(det().open, false);
  assert.ok([...det().querySelectorAll('button')].some(b => b.textContent.includes('ab 4,7')));
  det().open = true;
  await sleep(20);
  p.btn('ab 4,7').click();
  await until(() => det().querySelector('summary').textContent.includes('2 aktiv'));
  assert.equal(det().open, true);
});

test('R6-57: Hilfezeilen verschwinden nach 5 Panelaufrufen oder mit „Verstanden“', { skip }, async () => {
  const paging = p => p.box().textContent.includes('Blättern oder Karte verschieben');
  const store = {};
  for (let i = 1; i <= 5; i++) {
    const p = await open(store);
    assert.ok(paging(p), 'Aufruf ' + i);
    store.hints = p.chrome.data.hints;
    assert.equal(store.hints.n, i);
  }
  assert.ok(!paging(await open(store)), '6. Aufruf ohne Hilfe');
  const p = await open();
  [...p.box().querySelectorAll('button')].filter(b => b.textContent === 'Verstanden').at(-1).click();
  await until(() => !paging(p));
  assert.ok(!p.box().textContent.includes('Tasten:'));
  assert.deepEqual(p.chrome.data.hints, { off: true });
});

test('R6-59: Umschalter Gesamtbudget rechnet mit den Nächten und wertet gegen den Gesamtpreis', { skip }, async () => {
  const p = await open({ quick: { budgetNight: 120, budgetCurrency: '€', wishes: [] } });
  const input = () => p.box().querySelector('input[type=number][aria-label^="Budget"]');
  p.box().querySelector('[data-budget-mode="total"]').click();
  await until(() => input().getAttribute('aria-label') === 'Budget gesamt in €');
  assert.equal(input().value, '480');
  assert.match(p.box().textContent, /Budget 480 € für 4 Nächte/);
  assert.match(await copy(p), /Budget 480 €(?!\/)/);
  const i = input(); i.value = '1000'; i.onchange();
  await until(() => /Budget 1000 € für 4 Nächte/.test(p.box().textContent));
  assert.equal(p.chrome.data.quick.budgetNight, 250);
  p.box().querySelector('[data-budget-mode="night"]').click();
  await until(() => input().getAttribute('aria-label') === 'Budget pro Nacht in €');
  assert.equal(input().value, '250');
});

test('R6-59: Umschalten ohne neue Eingabe verändert das Gesamtbudget nicht', { skip }, async () => {
  const p = await open({ quick: { budgetNight: 333, budgetTotal: 1000, budgetMode: 'night', budgetCurrency: '€', wishes: [] } }, BASE.replace('05-05', '05-04'));
  p.box().querySelector('[data-budget-mode="total"]').click();
  await until(() => p.chrome.data.quick.budgetMode === 'total' && p.box().querySelector('[data-budget-mode="total"].on'));
  assert.equal(p.chrome.data.quick.budgetTotal, 1000);
});

test('R6-59: Umschalten bei umgerechneter Währung behält Betrag und Währung', { skip }, async () => {
  const p = await open({ quick: { budgetNight: 333, budgetTotal: 1000, budgetMode: 'night', budgetCurrency: '$', wishes: [] } }, BASE.replace('05-05', '05-04'));
  p.box().querySelector('[data-budget-mode="total"]').click();
  await until(() => p.chrome.data.quick.budgetMode === 'total' && p.box().querySelector('[data-budget-mode="total"].on'));
  const { budgetNight, budgetTotal, budgetCurrency } = p.chrome.data.quick;
  assert.deepEqual([budgetNight, budgetTotal, budgetCurrency], [333, 1000, '$']);
});

test('R6-59: ohne Nächtezahl kein Umschalter, es gilt der Wert pro Nacht', { skip }, async () => {
  const p = await open({ quick: { budgetMode: 'total', budgetNight: 120, budgetTotal: 480, budgetCurrency: '€', wishes: [] } }, 'https://www.airbnb.de/s/Barcelona/homes?adults=2');
  assert.equal(p.box().querySelector('[data-budget-mode]'), null);
  assert.equal(p.box().querySelector('input[type=number][aria-label^="Budget pro Nacht"]').value, '120');
});

test('R6-60: Kinder zählen als Gäste, Babys nicht', { skip }, async () => {
  const p = await open({}, BASE + '&children=2&infants=1');
  assert.match(p.box().textContent, /4 Personen/);
  const solo = await open({}, 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-05-01&checkout=2026-05-05&adults=1&infants=2');
  assert.match(solo.box().textContent, /1 Person(?!en)/);
});

test('R6-61: ohne Budget zählt die Lage im Seitenpreis, ohne „über Budget“-Warnung', () => {
  require('../extension/core.js');
  require('../extension/rank.js');
  const R = globalThis.StayMatchRank;
  const list = [300, 100, 200, 500].map((p, i) => ({ id: String(i), title: 'T' + p, totalPrice: p, isTotal: false, currency: '€', rating: 4.8, reviewCount: 50 }));
  const ranked = R.rankListings(list, { nights: 2 });
  assert.deepEqual(ranked.map(l => l.totalPrice), [100, 200, 300, 500]);
  assert.equal(ranked[0].rank.parts.price, 1);
  assert.ok(Math.abs(ranked[3].rank.parts.price - 0.3) < 1e-9);
  assert.ok(ranked.every(l => !l.rank.unsuitable && !l.rank.warn.some(w => /Budget/.test(w))));
  // mit Budget oder Wunsch „Luxus“ gilt die alte Regel
  assert.equal(R.rankListings(list, { nights: 2, budgetPerNight: 200 }).find(l => l.totalPrice === 100).rank.parts.price, R.priceScore(200, 400));
  assert.ok(R.rankListings(list, { nights: 2, wishes: ['luxury'] }).every(l => l.rank.parts.price == null));
  // zu wenige Preise: kein Vergleich
  assert.ok(R.rankListings(list.slice(0, 2), { nights: 2 }).every(l => l.rank.parts.price == null));
});

test('R6-61 Review: Gleichstände am Rand bekommen die Endwerte; Seitenpreise gehen an Einzelrechnungen mit', () => {
  require('../extension/rank.js');
  const R = globalThis.StayMatchRank;
  const l = (id, p) => ({ id, totalPrice: p, isTotal: false, currency: '€' });
  const price = list => Object.fromEntries(R.rankListings(list, {}).map(x => [x.id, x.rank.parts.price]));
  const low = price([l('a', 100), l('b', 100), l('c', 200)]), high = price([l('a', 100), l('b', 200), l('c', 200)]);
  assert.strictEqual(low.a, 1);
  assert.ok(Math.abs(high.b - 0.3) < 1e-9);
  const pagePrices = R.pagePricesOf([l('a', 100), l('b', 200), l('c', 300)], {});
  assert.ok(Math.abs(R.rankListings([l('old', 300)], { pagePrices })[0].rank.parts.price - 0.3) < 1e-9);
  // ohne Budget entfernt der Netto-Vorbehalt die Lage im Seitenpreis nicht
  const net = R.rankListings([{ ...l('a', 100), feesIncluded: false }, l('b', 200), l('c', 300)], {});
  assert.strictEqual(net.find(x => x.id === 'a').rank.parts.price, 1);
});
