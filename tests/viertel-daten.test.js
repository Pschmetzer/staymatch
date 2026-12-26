// Backlog I-52 ff.: absolute Schwellen und weitere Verfeinerungen der Viertel-Wertung
const test = require('node:test');
const assert = require('node:assert');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const A = () => ({ name: 'A', lat: 41.4, lon: 2.16 });
const at = (cat, n, tags) => Array.from({ length: n }, () => ({ lat: 41.4003, lon: 2.16, cat, tags }));

test('absolute Schwelle: die einzige Bar im Dorf gibt nicht volle Party-Punkte', () => {
  const [a] = SM.scoreAreas([A()], at('party', 1), 800);
  assert.ok(a.norm.party < 0.3, String(a.norm.party));
  const [b] = SM.scoreAreas([A()], at('party', 30), 800);
  assert.ok(b.norm.party >= 0.9, String(b.norm.party));
  assert.ok(SM.refFloor('party', 500) < SM.refFloor('party', 800));
});
