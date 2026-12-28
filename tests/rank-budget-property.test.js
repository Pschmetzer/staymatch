// R5-139: Eigenschaft „monoton im Budget“ für die Plugin-Wertung (extension/rank.js). Eigene Datei: web/ und extension/ teilen globale Namen.
// Bis zum doppelten Preis schadet mehr Budget nie. Darüber sinkt der Preis-Anteil absichtlich (sehr günstig: „evtl. Haken“),
// aber nie unter 0,8. Streng monoton im Budget ist die Wertung also nicht.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;

// feste Zufallsfolge, damit Fehlschläge reproduzierbar sind
let seed = 12345;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

test('Score in [0,100]; bis Budget = 2 × Preis monoton im Budget, darüber Preis-Anteil mindestens 0,8', () => {
  for (let i = 0; i < 500; i++) {
    const price = 20 + Math.floor(rnd() * 500);
    const l = { id: 'x', kind: 'Wohnung', rating: 3 + rnd() * 2, reviewCount: Math.floor(rnd() * 300), totalPrice: price, currency: '€', badges: [] };
    let last = null;
    for (let k = 1; k <= 40; k++) {
      const f = k / 10, r = R.scoreListing(l, { people: 1 + (i % 4), nights: 3, budgetPerNight: price * f });
      assert.ok(r.score >= 0 && r.score <= 100);
      if (k > 20) assert.ok(r.parts.price >= 0.8 - 1e-9, `price=${price} f=${f}`);
      else if (last) assert.ok(r.score >= last.score && r.parts.price >= last.parts.price - 1e-9, `price=${price} f=${f}: ${last.score} → ${r.score}`);
      last = r;
    }
  }
});
