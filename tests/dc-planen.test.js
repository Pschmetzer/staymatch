// Reiseplaner: Rechnung (web/planen-core.js)
const test = require('node:test');
const assert = require('node:assert');
const C = require('../web/planen-core.js');

const sum = a => a.reduce((s, x) => s + x, 0);

test('237: Cent-Aufteilung stimmt in der Summe', () => {
  assert.deepStrictEqual(C.splitCents(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepStrictEqual(C.splitCents(10, [0, 0]), [5, 5]);
});

test('237: nach Größe zahlt das größere Zimmer mehr', () => {
  const p = C.rentBySize(900, [{ size: 20, people: 1 }, { size: 10, people: 1 }], 0.4);
  assert.deepStrictEqual(p, [540, 360]);
  assert.strictEqual(sum(C.rentBySize(100, [{ people: 1 }, { people: 1 }, { people: 1 }], 0.4).map(x => Math.round(x * 100))), 10000);
});

test('237: Auktion ist neidfrei und ergibt genau die Miete', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let k = 0; k < 200; k++) {
    const n = 2 + (k % 4), total = 1000;
    const v = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.round(rnd() * 500)));
    const { room, price } = C.rentAuction(total, v);
    assert.strictEqual(new Set(room).size, n);
    assert.strictEqual(sum(price.map(x => Math.round(x * 100))), total * 100);
    for (let i = 0; i < n; i++) for (let r = 0; r < n; r++) {
      assert.ok(v[i][room[i]] - price[room[i]] >= v[i][r] - price[r] - 0.03, `Neid bei ${JSON.stringify(v)}`);
    }
  }
  assert.strictEqual(C.rentAuction(100, [[1, 2]]), null);
});
