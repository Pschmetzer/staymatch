// R7-651/653: Spiele auf der Suchseite. Synthetische Daten.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/games.js');
const { StayMatchGames: G } = globalThis;
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

const perNight = l => l.pricePerNight;

test('R7-651 Runden: nur verlässliche Preise, mindestens drei, höchstens zehn', () => {
  const list = Array.from({ length: 14 }, (_, i) => ({ id: String(i), pricePerNight: 100 + i }));
  assert.equal(G.priceRounds(list, 4, perNight).length, 10);
  assert.deepEqual(G.priceRounds(list.slice(0, 2), 4, perNight), []);
  const bad = [{ pricePerNight: 0 }, { pricePerNight: 90, priceImplausible: true }, { pricePerNight: 90, priceWord: false }, { pricePerNight: null }];
  assert.deepEqual(G.priceRounds(bad, 4, perNight), []);
  assert.equal(G.deviation(80, 100), -20);
  assert.deepEqual(G.summary([-20, 10]), { n: 2, off: 15, bias: -5 });
  assert.equal(G.summary([]), null);
});

const openPanel = async (chrome = chromeMock()) => {
  const { doc } = makePage({ body: searchBody(), chrome });
  const sm = await until(() => shadow(doc, 'sm-search')?.querySelector('[data-key="game-price"]'));
  return { doc, w: doc.defaultView, chrome, sm };
};

test('R7-651 Spiel: ohne Preise, Tipp zeigt Abweichung, Esc schließt', { skip }, async () => {
  const { doc, w, sm } = await openPanel();
  sm.click();
  const root = () => shadow(doc, 'sm-game');
  const dialog = root().querySelector('[role="dialog"]');
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.ok(!/€\s*\d|\d\s*€/.test(dialog.textContent), 'vor dem Tipp steht kein Betrag im Dialog');
  const input = root().querySelector('input');
  assert.ok(input.getAttribute('aria-label'));
  input.value = '100';
  root().querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  assert.match(root().querySelector('[role="status"]').textContent, /pro Nacht/);
  assert.ok(root().querySelector('[data-next]'));
  dialog.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(doc.getElementById('sm-game'), null);
});

test('R7-652 Blindverkostung: Stimme ohne Fotos wird gemerkt und bleibt beim späteren Umentscheiden', { skip }, async () => {
  const chrome = chromeMock({ settings: { blind: true } });
  const { doc } = await openPanel(chrome);
  const id = shadow(doc, 'sm-search').querySelector('[data-vote$=":1"]').getAttribute('data-vote').split(':')[0];
  const press = v => shadow(doc, 'sm-search').querySelector(`[data-vote="${id}:${v}"]`).click();
  press(1);
  await until(() => chrome.data['l:' + id]?.vote === 1);
  assert.equal(chrome.data['l:' + id].blindVote, 1);
  await chrome.storage.local.set({ settings: { blind: false } });
  await D.sleep(100);
  press(-1);
  await until(() => chrome.data['l:' + id]?.vote === -1);
  assert.equal(chrome.data['l:' + id].blindVote, 1);
});

const duelItem = (id, price, rating, area = null) => ({ id, rank: { parts: { price, rating, area } } });
const BASE = { price: 0.2, rating: 0.2, area: 0.3 };

test('R7-653 Schätzung: wer immer günstig wählt, bekommt mehr Gewicht auf den Preis', () => {
  const picks = [1, 2, 3, 4, 5].map(i => ({ win: { price: 0.9, rating: 0.4 + i / 100 }, lose: { price: 0.4, rating: 0.8 } }));
  const f = G.estimateWeights(picks, BASE);
  assert.ok(f.price > 1 && f.rating === 0.5, JSON.stringify(f));
  assert.equal(f.area, undefined, 'ohne Lage-Daten kein Lage-Faktor');
  assert.equal(G.estimateWeights([], BASE), null);
  assert.equal(G.estimateWeights(picks.slice(0, 1), BASE), null);
});

test('R7-653 Paare: höchstens zehn, jede Unterkunft höchstens dreimal, zu wenige ergeben keine', () => {
  const list = Array.from({ length: 12 }, (_, i) => duelItem(String(i), i / 12, 1 - i / 12));
  const pairs = G.duelPairs(list);
  assert.equal(pairs.length, 10);
  const uses = {};
  for (const l of pairs.flat()) uses[l.id] = (uses[l.id] || 0) + 1;
  assert.ok(Object.values(uses).every(n => n <= 3));
  assert.deepEqual(G.duelPairs(list.slice(0, 2)), []);
});

test('R7-653 Duell im Panel: durchspielen und Gewichte übernehmen', { skip }, async () => {
  const { doc, chrome } = await openPanel();
  shadow(doc, 'sm-search').querySelector('[data-key="game-duel"]').click();
  const root = shadow(doc, 'sm-game');
  // immer die günstigere Unterkunft wählen
  const price = el => Number(el.closest('.game-item').textContent.match(/([\d.]+)\s*€ pro Nacht/)[1].replace('.', ''));
  for (let i = 0; i < 10 && root.querySelector('[data-pick]'); i++) [...root.querySelectorAll('[data-pick]')].sort((a, b) => price(a) - price(b))[0].click();
  const apply = root.querySelector('[data-apply]');
  assert.ok(apply, root.textContent);
  apply.click();
  await until(() => chrome.data.quick?.weights?.price);
  assert.ok(chrome.data.quick.weights.price > 1, JSON.stringify(chrome.data.quick.weights));
  assert.equal(doc.getElementById('sm-game'), null);
});
