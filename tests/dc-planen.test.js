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

const P = o => ({ snore: false, light: false, early: false, late: false, partner: -1, ...o });

test('238: Paar zusammen, Schnarcher nicht zu Leichtschläfern', () => {
  const people = [P({ snore: true }), P({ light: true }), P({ partner: 3 }), P({ partner: 2 }), P({}), P({ snore: true })];
  const { room, cost } = C.assignRooms(people, [2, 2, 2]);
  assert.strictEqual(room[2], room[3]);
  assert.strictEqual(room[0], room[5], 'die Schnarcher teilen ein Zimmer');
  assert.strictEqual(cost, 0);
  assert.deepStrictEqual(C.conflicts(people, room), []);
});

test('238: zu wenig Betten, und 12 Personen bleiben schnell', () => {
  assert.strictEqual(C.assignRooms([P(), P(), P()], [2]), null);
  const people = Array.from({ length: 12 }, (_, i) => P({ snore: i % 2 === 0, light: i % 3 === 0, early: i % 4 === 0, late: i % 5 === 0 }));
  const t = Date.now();
  const { room } = C.assignRooms(people, [2, 3, 1, 4, 2]);
  assert.ok(Date.now() - t < 3000);
  assert.ok(room.every(r => r >= 0));
});

test('239: Salden gleichen sich aus, wenige Überweisungen', () => {
  const costs = [{ amount: 90, payer: 0, for: [0, 1, 2] }, { amount: 10, payer: 1, for: [0, 1] }];
  const b = C.balances(3, costs);
  assert.deepStrictEqual(b, [5500, -2500, -3000]);
  const moves = C.settle(b);
  assert.strictEqual(moves.length, 2);
  for (const m of moves) { b[m.from] += m.amount; b[m.to] -= m.amount; }
  assert.deepStrictEqual(b, [0, 0, 0]);
});

test('239: CSV im Splitwise-Format, Formeln entschärft', () => {
  const csv = C.splitwiseCsv(['Lena', '=HYPERLINK("x")'], [{ what: 'Essen, Abend', amount: 20, payer: 0, for: [0, 1] }], '2027-05-01');
  const [head, row] = csv.trim().split('\r\n');
  assert.strictEqual(head, 'Date,Description,Category,Cost,Currency,Lena,"\'=HYPERLINK(""x"")"');
  assert.strictEqual(row, '2027-05-01,"Essen, Abend",General,20.00,EUR,10.00,-10.00');
});

test('240: Budget je Person, niemand über seinem Höchstbetrag', () => {
  assert.deepStrictEqual(C.budgets([120, 300, 300]), { equal: 360, capped: 720 });
  assert.strictEqual(C.budgets([120, '']), null);
  assert.deepStrictEqual(C.fairShares(600, [120, 300, 300]), [120, 240, 240]);
  assert.deepStrictEqual(C.fairShares(300, [120, 300, 300]), [100, 100, 100]);
  assert.strictEqual(C.fairShares(721, [120, 300, 300]), null);
});

test('240: Airbnb-Link mit Höchstpreis je Nacht', () => {
  const u = new URL(C.airbnbSearch({ lang: 'de', city: 'Porto Alto', checkin: '2027-05-01', checkout: '2027-05-05', adults: 3, total: 402 }));
  assert.strictEqual(u.pathname, '/s/Porto%20Alto/homes');
  assert.strictEqual(u.searchParams.get('price_max'), '100');
  assert.strictEqual(C.isDate('2027-02-30'), false);
});

test('241: Städte finden, Treffpunkt liegt fair dazwischen', () => {
  assert.strictEqual(C.findCity('muenchen').name, 'München');
  assert.strictEqual(C.findCity('Vienna').name, 'Wien');
  assert.strictEqual(C.findCity('Atlantis'), null);
  const km = C.km(C.findCity('Berlin'), C.findCity('Wien'));
  assert.ok(km > 500 && km < 550, String(km));
  const [best] = C.meetingPoints([C.findCity('Hamburg'), C.findCity('München')]);
  assert.ok(best.worst < 5.5, best.city.name);
  assert.strictEqual(C.leg(C.findCity('Rom'), C.findCity('Rom')).mode, 'home');
  assert.strictEqual(C.leg(C.findCity('Berlin'), C.findCity('Lissabon')).mode, 'flight');
});

test('243: bester Zeitraum, Wochenende und eingetragener Preis', () => {
  const people = [[['2027-05-01', '2027-05-20']], [['2027-05-03', '2027-05-09'], ['2027-05-14', '2027-05-18']], [['2027-05-03', '2027-05-18']]];
  const w = C.dateWindows(people, 3);
  assert.deepStrictEqual(w[0].who, [0, 1, 2]);
  assert.strictEqual(w[0].weekend, 0);
  assert.strictEqual(w[0].start, '2027-05-03'); // Montag
  const p = C.dateWindows(people, 3, { '2027-05-14': 200, '2027-05-03': 300 });
  assert.strictEqual(p[0].start, '2027-05-14');
  assert.deepStrictEqual(C.dateWindows(people, 30), []);
});

test('Antwort-Link wird mit dem eigenen Stand zusammengeführt', () => {
  const mine = { id: 'a', people: [{ id: 'p1', name: 'Lena', free: [['2027-05-01', '2027-05-05']] }], rooms: [], costs: [{ id: 'c1' }], trip: { city: 'Rom' }, rent: { bids: { p1: { r1: 5 } } }, poll: { nights: 3, prices: {} } };
  const shared = { id: 'a', people: [{ id: 'p1', name: '', free: [] }, { id: 'p2', name: 'Tom' }], rooms: [], costs: [{ id: 'c2' }], trip: { city: '' }, rent: { bids: { p2: { r1: 7 } } }, poll: { nights: 4, prices: {} } };
  const m = C.merge(mine, shared);
  assert.deepStrictEqual(m.people.map(p => p.id), ['p1', 'p2']);
  assert.strictEqual(m.people[0].free.length, 1);
  assert.strictEqual(m.people[0].name, 'Lena');
  assert.deepStrictEqual(m.costs.map(c => c.id), ['c1', 'c2']);
  assert.strictEqual(m.trip.city, 'Rom');
  assert.deepStrictEqual(Object.keys(m.rent.bids), ['p1', 'p2']);
  assert.strictEqual(m.poll.nights, 4);
});

test('245: Packliste folgt Ziel, Monat und Aktivitäten', () => {
  const keys = o => C.packingList(o).flatMap(g => g.items.map(i => i[0]));
  const summer = keys({ city: 'Barcelona', month: '07', nights: 4, acts: { beach: true } });
  assert.ok(summer.includes('swim') && summer.includes('light') && !summer.includes('coat'));
  assert.strictEqual(summer.filter(k => k === 'sun').length, 1);
  const winter = keys({ city: 'London', month: '01', nights: 10, acts: {} });
  assert.ok(winter.includes('coat') && winter.includes('adapter') && winter.includes('laundry') && !winter.includes('swim'));
  assert.ok(keys({ city: '', month: '', nights: 0 }).includes('layer'));
});

test('IDEEN 484: Kalender zählt je Nacht, der Abreisetag nicht, Wochen ab Montag', () => {
  const months = C.calendar([[['2026-05-30', '2026-06-02']], [['2026-05-31', '2026-06-01'], ['', '']], []]);
  assert.deepEqual(months.map(m => [m.month, m.lead, m.days.length]), [['2026-05', 4, 31], ['2026-06', 0, 30]]);
  assert.deepEqual(months[0].days[29], { date: '2026-05-30', who: [0] });
  assert.deepEqual(months[0].days[30].who, [0, 1]);
  assert.deepEqual(months[1].days.slice(0, 2).map(d => d.who), [[0], []]);
  assert.deepEqual(C.calendar([[['2026-06-02', '2026-06-01']]]), []);
  assert.equal(C.calendar([[['2026-01-01', '2026-12-31']]]).length, 6);
});
