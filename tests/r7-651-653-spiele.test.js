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
