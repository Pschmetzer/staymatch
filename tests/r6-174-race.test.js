// R6-174: Zwei überlappende Suchläufe: der zuletzt gestartete gewinnt, auch wenn der erste später fertig wird.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

const CARDS = [{ id: '111', price: 600, rating: '4.90', count: 100 }, { id: '222', price: 450, rating: '4.80', count: 80 }];

async function setup() {
  const chrome = D.chromeMock();
  const get = chrome.storage.local.get;
  let hold = false;
  const held = [];
  // Nur der große Lese-Aufruf von handleSearch (mit 'pool' und 'filters') lässt sich anhalten
  chrome.storage.local.get = async k => {
    const result = await get(k);
    if (hold && Array.isArray(k) && k.includes('pool') && k.includes('filters')) { hold = false; await new Promise(r => held.push(r)); }
    return result;
  };
  const page = D.makePage({ body: D.searchBody(CARDS, false), chrome });
  await D.until(() => D.shadow(page.doc, 'sm-search')?.querySelector('.item'));
  const panel = () => D.shadow(page.doc, 'sm-search').textContent;
  const setPrice = (id, v) => { page.doc.querySelector(`a[href*="/rooms/${id}"]`).parentElement.querySelector('[data-testid="price-availability-row"]').textContent = `${v} € Gesamtpreis`; };
  return { ...page, panel, setPrice, holdNext: () => { hold = true; }, held };
}

test('R6-174: ein älterer Lauf überschreibt das Ergebnis des neueren nicht', { skip }, async () => {
  const { api, panel, setPrice, holdNext, held, chrome } = await setup();
  setPrice('111', 700);
  holdNext();
  const first = api.handleSearch();
  await D.until(() => held.length === 1);
  setPrice('111', 800);
  await api.handleSearch();
  assert.match(panel(), /800 €/);
  held[0]();
  await first;
  await D.sleep(20);
  assert.match(panel(), /800 €/);
  assert.doesNotMatch(panel(), /700 €/);
  assert.equal(chrome.data.lastSearch.top.find(l => l.id === '111').totalPrice, 800);
});

test('R6-174: ein Lauf mit gleichem Stand verwirft den laufenden nicht', { skip }, async () => {
  const { api, panel, setPrice, holdNext, held } = await setup();
  setPrice('111', 700);
  holdNext();
  const first = api.handleSearch();
  await D.until(() => held.length === 1);
  await api.handleSearch(); // gleiche Signatur: kehrt sofort zurück
  held[0]();
  await first;
  assert.match(panel(), /700 €/);
});
