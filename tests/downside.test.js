// IDEEN Nr. 789 (Teufelsadvokat): der größte Nachteil eines Viertels in einem Satz. Selbst gebaute Zahlen, kein Netz.
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../web/i18n.js');
require('../web/i18n-en-scoring.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const zero = () => ({ party: 0, chill: 0, sights: 0, food: 0, transit: 0, shop: 0, sport: 0, kids: 0 });
const area = (o = {}) => ({ norm: { ...zero(), chill: 1, food: 1, transit: 1 }, counts: { ...zero(), chill: 30 }, nearest: { transit: 200 }, centerDist: 1000, ...o });
const chill = [{ name: 'A', type: 'chill' }];

test('Teufelsadvokat: fehlt der Gruppe das Wichtigste, steht das da', () => {
  const a = area({ norm: { ...zero(), party: 0, chill: 1 } });
  const s = SM.downside(a, [{ name: 'P', w: { ...zero(), party: 1 } }]);
  assert.match(s, /^Größter Nachteil: wenig .* \(0 im Umkreis\)\.$/);
});

test('Teufelsadvokat: keine Bahn oder weit zur Bahn, sonst weit vom Zentrum', () => {
  const ppl = [{ name: 'P', w: { ...zero(), chill: 1 } }];
  assert.match(SM.downside(area({ nearest: { transit: null } }), ppl), /keine Bahn/);
  assert.match(SM.downside(area({ nearest: { transit: 1100 } }), ppl), /weit zur Bahn \(1100 m\)/);
  assert.match(SM.downside(area({ centerDist: 5200 }), ppl), /weit vom Zentrum \(5,2 km\)/);
});

test('Teufelsadvokat: nichts Auffälliges ergibt keinen erfundenen Satz', () => {
  assert.equal(SM.downside(area(), [{ name: 'P', w: { ...zero(), chill: 1 } }]), '');
  assert.equal(SM.downside(area(), []), '');
  assert.equal(SM.downside(null, chill), '');
});
