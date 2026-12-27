// Gruppenrunde (IDEEN 791, 792, 805, 806, 808): web/app-runde.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const H = require('./helpers/app-dom.js');
const skip = !H.hasDom && 'jsdom nicht installiert (npm ci --prefix tests)';

const TWO = [{ name: 'Ana', type: 'party' }, { name: 'Ben', type: 'chill' }];
const boot = (opt = {}) => {
  const w = H.bootApp({ storage: { sm_people: TWO }, ...opt });
  w.confirm = () => true;
  w.eval(fs.readFileSync(path.join(H.web, 'app-runde.js'), 'utf8') + '\n//# sourceURL=app-runde.js');
  return w;
};

test('Joker: jede Person streicht genau einmal, das Viertel verschwindet und bleibt weg', { skip }, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await H.search(w, 'Barcelona');
  const names = () => w.SMApp.view().ranked.map(a => a.name), first = names()[0];
  $('jokerBox').querySelector('[data-joker="0"]').click();
  await H.until(() => !names().includes(first));
  assert.match($('jokerBox').textContent, new RegExp(`Ana: Joker gespielt, ${first}`));
  assert.equal($('jokerBox').querySelector('[data-joker="0"]'), null);
  assert.ok($('jokerBox').querySelector('[data-joker="1"]'));
  // „Nicht interessiert“ zurücknehmen hebt den Joker nicht auf
  w.localStorage.setItem('sm_hidden', '{}');
  w.SMApp.rescore();
  await H.until(() => Object.values(JSON.parse(w.localStorage.getItem('sm_hidden'))).flat().length === 1);
  await H.until(() => !names().includes(first));
  assert.deepEqual(w.errors, []);
  w.close();
});

test('Joker: Regeln und Kurzform für den Link', () => {
  const w = boot();
  const api = w.SMRunde.api;
  assert.equal(api.canJoker({}, 'Ana', 2), true);
  assert.equal(api.canJoker({ Ana: 'x' }, 'Ana', 2), false);
  assert.equal(api.canJoker({ Ana: 'x', Ben: 'y' }, 'Umbenannt', 2), false);
  assert.deepEqual(JSON.parse(JSON.stringify(api.packJokers({ Ben: 'k' }, ['Ana', 'Ben']))), [[1, 'k']]);
  assert.deepEqual({ ...api.unpackJokers([[1, 'k'], [7, 'z'], ['x', 1], null], ['Person 1', 'Person 2']) }, { 'Person 2': 'k' });
  w.close();
});
