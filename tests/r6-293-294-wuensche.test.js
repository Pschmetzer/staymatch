// R6-293 (Wünsche als Airbnb-Filter), R6-294 (Hinweis bei „Ganze Unterkunft“ + „Luxus“)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const { bootApp, hasDom } = require('./helpers/app-dom.js');
const S = globalThis.StayMatch;

const params = o => new URL(S.airbnbUrl({ lat: 41.4, lon: 2.16, name: 'Gràcia', city: 'Barcelona', ...o })).searchParams;

test('airbnbUrl: Superhost und WLAN werden zu Airbnb-Filtern, ohne Haken fehlen sie', () => {
  const on = params({ superhost: true, wifi: true });
  assert.equal(on.get('superhost'), 'true');
  assert.deepEqual(on.getAll('amenities[]'), ['4']);
  const off = params({});
  assert.equal(off.has('superhost'), false);
  assert.equal(off.has('amenities[]'), false);
});

const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const wins = [];
test.after(() => wins.forEach(w => w.close()));
const boot = sm_wishes => { const w = bootApp({ storage: { sm_wishes } }); wins.push(w); return w; };
const HINT = /Hotel-Suiten zählen auf Airbnb als Zimmer/;

test('Hinweis nur bei beiden Haken, beim Start und beim Umschalten', dom, () => {
  const w = boot(['whole', 'luxury']);
  const hint = w.document.getElementById('suiteHint');
  assert.match(hint.textContent, HINT);
  const box = v => w.document.querySelector(`#wishes input[value="${v}"]`);
  box('whole').click();
  assert.equal(hint.textContent, '');
  box('whole').click();
  assert.match(hint.textContent, HINT);
  box('luxury').click();
  assert.equal(hint.textContent, '');
  assert.equal(boot(['luxury']).document.getElementById('suiteHint').textContent, '');
});
