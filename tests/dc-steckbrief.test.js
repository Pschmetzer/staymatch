// I-302: Steckbrief je Viertel aus den Zahlen.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js'); require('../web/i18n.js'); require('../web/scoring.js');
const { persona } = globalThis.StayMatch;

test('Steckbrief: stärkste Merkmale zuerst, höchstens drei, dazu die Nacht', () => {
  const a = { centerDist: 3000, norm: { party: 0.9, chill: 0.95, food: 0.7, sights: 0.65, clubs: 0 } };
  assert.equal(persona(a), 'viel Grün und Cafés, viele Bars, viele Restaurants');
  assert.equal(persona({ centerDist: 5000, norm: { party: 0.05, chill: 0.8 } }), 'viel Grün und Cafés, kaum Bars, nachts eher ruhig (geschätzt)');
  assert.equal(persona({ centerDist: 0, norm: { party: 1 } }), 'viele Bars, nachts eher laut (geschätzt)');
  assert.equal(persona({}), '');
});
