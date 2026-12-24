// Grenzfälle der Viertel-Wertung: weakness, pickDiverse, categoriesOf (dc-task:0861638890)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const area = (name, lat, lon) => ({ name, lat, lon });

test('weakness: keine Gewichte oder keine Lücke ergibt null', () => {
  assert.equal(SM.weakness({}, {}, {}), null);
  assert.equal(SM.weakness({ party: 1 }, { party: 9 }, { party: 1 }), null); // Wunsch voll erfüllt
  assert.equal(SM.weakness({ party: 0 }, {}, { party: 0 }), null); // Gewicht 0 zählt nicht
});

test('weakness: nur negative Gewichte melden „zu viel“, nur wenn etwas da ist', () => {
  assert.equal(SM.weakness({ party: 0 }, { party: 0 }, { party: -1 }), null);
  const w = SM.weakness({ party: 0.8 }, { party: 12 }, { party: -1 });
  assert.equal(w.kind, 'toomuch');
  assert.equal(w.count, 12);
});

test('weakness: nimmt die größte Lücke, Wunsch ohne Treffer fehlt ganz', () => {
  const w = SM.weakness({ chill: 0.9, sights: 0 }, { sights: 0 }, { chill: 1, sights: 1 });
  assert.equal(w.kind, 'missing');
  assert.ok(w.gap > 0.99);
});

test('pickDiverse: leere Liste und Unendlich', () => {
  assert.deepEqual(SM.pickDiverse([]), []);
  const far = [area('A', 41, 2), area('B', 42, 3), area('C', 43, 4)];
  assert.equal(SM.pickDiverse(far, Infinity).length, 3);
});

test('pickDiverse: Nachbarn im Mindestabstand fallen weg, die Reihenfolge bleibt', () => {
  const list = [area('A', 41, 2), area('B', 41.0005, 2), area('C', 41.5, 2)];
  assert.deepEqual(SM.pickDiverse(list, 8, 1000).map(a => a.name), ['A', 'C']);
  assert.deepEqual(SM.pickDiverse(list, 1, 1000).map(a => a.name), ['A']);
  assert.equal(SM.pickDiverse(list, 8, 0).length, 3); // Abstand 0: nichts wird unterdrückt
});

test('categoriesOf: leere und unbekannte Tags', () => {
  assert.deepEqual(SM.categoriesOf({}), []);
  assert.deepEqual(SM.categoriesOf({ amenity: 'nichts-bekanntes' }), []);
});

test('0 Personen: Gruppenwert 0, kein Absturz, kein Nachteil-Satz', () => {
  const g = SM.groupScore({ party: 1 }, []);
  assert.deepEqual([g.total, g.min, g.avg, g.scores.length], [0, 0, 0, 0]);
  assert.equal(SM.downside({ norm: {}, counts: {} }, []), '');
});

test('nur negative Gewichte: 100 ohne Treffer, 0 bei voller Störung; nichts gewählt = 0', () => {
  assert.equal(SM.personScore({ party: 0 }, { party: -1 }), 100);
  assert.equal(SM.personScore({ party: 1 }, { party: -1 }), 0);
  assert.equal(SM.personScore({ party: 1 }, {}), 0);
});

test('Viertel ohne Orte: scoreAreas zählt überall 0, personScore bleibt im Bereich', () => {
  const areas = [area('Leer', 41.4, 2.17)];
  SM.scoreAreas(areas, []);
  assert.ok(Object.values(areas[0].counts).every(n => n === 0));
  const s = SM.personScore(Object.fromEntries(Object.keys(areas[0].counts).map(k => [k, 0])), { party: 1 });
  assert.equal(s, 0);
  assert.deepEqual(SM.scoreAreas([], []), []);
});

// Fehlerklassen statt Regex auf e.message (dc-task:3743469170)
test('overpassFetch: Netzfehler heißt network, Serverantwort server', async () => {
  const net = SM.overpassFetch([1, 2, 3, 4], null, null, { f: async () => { throw new TypeError('Failed to fetch'); }, stagger: 1 });
  await assert.rejects(net, e => SM.errorKind(e) === 'network');
  const busy = SM.overpassFetch([1, 2, 3, 4], null, null, { f: async () => ({ ok: false, status: 429, text: async () => '' }), stagger: 1 });
  await assert.rejects(busy, e => SM.errorKind(e) === 'server' && /überlastet/.test(e.message));
});

test('errorKind: Klasse kommt vom Werfer, Abbruch ist abort, Rest ist server', () => {
  assert.equal(SM.errorKind(SM.failure('empty', 'x')), 'empty');
  assert.equal(SM.errorKind(new DOMException('a', 'AbortError')), 'abort');
  assert.equal(SM.errorKind(new Error('Failed to fetch')), 'server'); // kein Raten am Text
  assert.equal(SM.errorKind(null), 'server');
});
