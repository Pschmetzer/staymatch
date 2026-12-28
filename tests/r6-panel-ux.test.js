// R6-41 ff.: Bedienung des Panels (jsdom, synthetische Seite, kein echtes Airbnb).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until, sleep } = D;
test.after(D.closeAll);

async function open(opts = {}) {
  const page = makePage({ body: searchBody(), chrome: chromeMock(), ...opts });
  await until(() => shadow(page.doc, 'sm-search')?.querySelector('.box .item'));
  return page;
}
const root = doc => shadow(doc, 'sm-search');
const box = doc => root(doc)?.querySelector('.box');
const button = (doc, re) => [...box(doc).querySelectorAll('button')].find(b => re.test(b.textContent));

test('R6-41: Fokus und Scrollstand bleiben nach einem Klick, der das Panel neu baut', { skip }, async () => {
  const { doc } = await open();
  for (const re of [/Vergleich/, /Top 5 zeigen/]) {
    const b = button(doc, re);
    b.focus();
    box(doc).scrollTop = 120;
    b.click();
    await sleep(60);
    const a = root(doc).activeElement;
    assert.ok(a && a !== b && a.isConnected, `Fokus nach ${re}`);
    assert.equal(a.dataset.key || a.textContent, b.dataset.key || b.textContent);
    assert.equal(box(doc).scrollTop, 120);
  }
});

test('R6-41: verschwindet der gedrückte Knopf, bleibt der Fokus im Panel', { skip }, async () => {
  const { doc } = await open();
  button(doc, /ab 4,7/).click();
  const reset = await until(() => button(doc, /Filter zurücksetzen/));
  reset.focus();
  reset.click();
  await until(() => !button(doc, /Filter zurücksetzen/));
  assert.ok(box(doc).contains(root(doc).activeElement) || root(doc).activeElement === box(doc));
});

test('R6-42: Budget-Feld bleibt beim Neuaufbau dasselbe Element, Fokus und Getipptes bleiben', { skip }, async () => {
  const { doc, chrome } = await open();
  const input = box(doc).querySelector('[data-key="budget"]');
  input.focus();
  input.value = '150';
  input.onchange();
  await sleep(80);
  assert.equal(box(doc).querySelector('[data-key="budget"]'), input);
  assert.equal(root(doc).activeElement, input);
  assert.equal(input.value, '150');
  assert.equal((await chrome.storage.local.get('quick')).quick.budgetNight, 150);
  input.value = '99'; // noch nicht bestätigt
  button(doc, /Vergleich/).click();
  assert.equal(input.value, '99');
  assert.equal(box(doc).querySelectorAll('.head').length, 1);
});

test('R6-43: Chip-Klick bewertet aus dem Zwischenspeicher, ohne Seite und Speicher neu zu lesen', { skip }, async () => {
  const chrome = chromeMock();
  const { doc, w } = await open({ chrome });
  await sleep(50);
  let parsed = 0, full = 0;
  const parse = w.StayMatchParse.parseSearch;
  w.StayMatchParse.parseSearch = d => { parsed++; return parse(d); };
  const get = chrome.storage.local.get;
  chrome.storage.local.get = k => { if (k === null) full++; return get(k); };
  const b = button(doc, /Ganze Unterkunft/i);
  b.click();
  assert.equal(button(doc, /Ganze Unterkunft/i).getAttribute('aria-pressed'), 'true', 'sofort, ohne Warten');
  await sleep(40);
  assert.equal(parsed + full, 0);
});

test('R6-43: ein 👎 aus einem anderen Tab wirkt beim nächsten Chip-Klick', { skip }, async () => {
  const chrome = chromeMock();
  const { doc } = await open({ chrome });
  const first = box(doc).querySelector('.item a.name').textContent;
  const id = box(doc).querySelector('.item a.name').href.match(/rooms\/(\d+)/)[1];
  await chrome.storage.local.set({ ['l:' + id]: { id, vote: -1, schema: 2 } });
  button(doc, /Ganze Unterkunft/i).click();
  assert.notEqual(box(doc).querySelector('.item a.name').textContent, first);
});

const press = (w, code) => w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { code, altKey: true, shiftKey: true, bubbles: true, composed: true }));
const closeBtn = doc => box(doc).querySelector('.head button:last-child');

test('R6-44: nach ✕ holt Alt+Shift+M das Panel aufgeklappt zurück', { skip }, async () => {
  const { doc, w } = await open();
  closeBtn(doc).click();
  assert.equal(doc.getElementById('sm-search'), null);
  press(w, 'KeyM');
  assert.ok(box(doc).querySelector('.item'));
  assert.ok(!box(doc).classList.contains('min'));
});

test('IDEEN 561: nach ✕ bleibt das Panel beim Blättern zu, bei neuer Suche kommt es wieder', { skip }, async () => {
  const { doc, w } = await open();
  closeBtn(doc).click();
  const turn = async url => { w.history.pushState({}, '', url); doc.querySelector('main').append(doc.createElement('div')); await sleep(1800); };
  await turn('?checkin=2026-05-01&checkout=2026-05-05&adults=4&items_offset=18&cursor=abc');
  assert.equal(doc.getElementById('sm-search'), null);
  await turn('/s/Hamburg/homes');
  assert.ok(await until(() => box(doc)));
});

test('R6-45: per Taste eingeklappt bleibt eingeklappt und ist gespeichert, auch nach Neuaufbau', { skip }, async () => {
  const chrome = chromeMock();
  const { doc, w } = await open({ chrome });
  press(w, 'KeyM');
  assert.ok(box(doc).classList.contains('min'));
  assert.equal((await chrome.storage.local.get('min:sm-search'))['min:sm-search'], true);
  press(w, 'KeyV');
  assert.ok(box(doc).classList.contains('min'));
});

test('R6-46: Unterkunfts-Panel öffnet eingeklappt, wenn es so gemerkt ist', { skip }, async () => {
  const chrome = chromeMock({ 'min:sm-room': true });
  const { doc } = makePage({ body: '<main><h1>Loft</h1></main>', url: 'https://www.airbnb.de/rooms/12345', chrome });
  const b = await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
  assert.ok(b.classList.contains('min'));
});

test('R6-47: Esc im Panel klappt ein, Esc auf der Seite nicht', { skip }, async () => {
  const { doc, w } = await open();
  const esc = target => target.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
  esc(doc.body);
  assert.ok(!box(doc).classList.contains('min'));
  const b = button(doc, /Vergleich/);
  b.focus();
  esc(b);
  assert.ok(box(doc).classList.contains('min'));
  assert.equal(root(doc).activeElement.dataset.key, 'toggle');
});

test('R6-48: auf schmalen Fenstern gilt die gemerkte Position nicht', { skip }, async () => {
  const chrome = chromeMock({ settings: { panelPos: { x: 200, y: 100 } } });
  const { doc, w } = await open({ chrome });
  assert.equal(box(doc).style.left, '200px');
  w.innerWidth = 400;
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(box(doc).style.left, '');
});

test('R6-50: Schlafsaal-Treffer stehen hinter geeigneten und sind als „nicht empfohlen“ markiert', { skip }, async () => {
  const chrome = chromeMock();
  const { doc, w } = await open({ chrome });
  const rank = w.StayMatchRank.rankListings;
  const first = box(doc).querySelector('.item a.name').textContent;
  // die bisher beste Unterkunft als ungeeignet werten
  w.StayMatchRank.rankListings = (l, ctx) => rank(l, ctx).map((x, i) => i ? x : { ...x, rank: { ...x.rank, unsuitable: true, unsuitableReasons: ['Schlafsaal'] } });
  button(doc, /Ganze Unterkunft/i).click();
  button(doc, /Ganze Unterkunft/i).click();
  assert.notEqual(box(doc).querySelector('.item a.name').textContent, first);
  assert.doesNotMatch(box(doc).querySelector('.item').textContent, /Nicht empfohlen/);
  button(doc, /Top 5/).click();
  await until(() => /Nicht empfohlen: Schlafsaal/.test(box(doc).textContent));
  const items = [...box(doc).querySelectorAll('.item.hotel')];
  assert.match(items.at(-1).textContent, /Nicht empfohlen: Schlafsaal/);
});

test('R6-51: Kopieren-Meldung steht in der dauerhaften Live-Region, die Zusammenfassung wird nicht wiederholt', { skip }, async () => {
  const { doc, w } = await open();
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
  const live = root(doc).querySelector('.sr-live');
  await sleep(80);
  button(doc, /kopieren/).click();
  await until(() => /Kopiert/.test(live.textContent));
  assert.equal(root(doc).querySelector('.sr-live'), live);
  assert.equal(box(doc).querySelectorAll('[role="status"]').length, 0);
  button(doc, /Vergleich/).click();
  await sleep(80);
  assert.match(live.textContent, /Kopiert/);
});

test('R6-42: was direkt nach dem Bestätigen getippt wird, überschreibt der Neuaufbau nicht', { skip }, async () => {
  const { doc } = await open();
  const input = box(doc).querySelector('[data-key="budget"]');
  input.value = '150';
  input.onchange();
  input.value = '1500'; // vor dem aufgeschobenen Neuaufbau weitergetippt
  await sleep(60);
  assert.equal(input.value, '1500');
});
