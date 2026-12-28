// R6-241: Daten der Stadt schon beim Zeigen auf Kachel oder Schnellwahl vorladen
const test = require('node:test');
const assert = require('node:assert/strict');
let dom = null;
try { dom = require('./helpers/app-dom.js'); require('jsdom'); } catch { dom = null; }

const links = w => [...w.document.querySelectorAll('link[rel=prefetch]')].map(l => l.getAttribute('href'));
const fire = (w, el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));

test('R6-241: Kachel, Schnellwahl und Eingabefeld wärmen die Stadtdaten einmal vor', { skip: !dom }, async () => {
  const w = dom.bootApp();
  const q = s => w.document.querySelector(s);
  assert.deepEqual(links(w), []);
  assert.ok(!w.requests.some(u => u.includes('index.json')), 'beim Start noch nichts');
  fire(w, q('#destGrid [data-city="Rom"] b'), 'pointerover');
  await dom.until(() => links(w).length === 1);
  fire(w, q('#cityChips [data-city="Rom"]'), 'focusin');
  q('#city').value = 'Wien'; fire(w, q('#city'), 'change');
  await dom.until(() => links(w).length === 2);
  q('#city').value = 'Nirgendwo'; fire(w, q('#city'), 'change');
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual(links(w), ['/data/rom.json', '/data/wien.json']);
  // Der vorgewärmte Index (evtl. offline, alt) gilt nicht für die Suche: sie holt ihn selbst
  const indexRequests = () => w.requests.filter(u => u.includes('index.json')).length;
  assert.equal(indexRequests(), 1);
  await dom.search(w, 'Rom');
  assert.equal(indexRequests(), 2);
  w.close();
});

test('R6-241: im Datensparmodus wird nichts vorgeladen', { skip: !dom }, async () => {
  const w = dom.bootApp({ beforeScripts: w => Object.defineProperty(w.navigator, 'connection', { value: { saveData: true } }) });
  fire(w, w.document.querySelector('#destGrid [data-city="Rom"]'), 'pointerover');
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual(links(w), []);
  w.close();
});
