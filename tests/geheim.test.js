// IDEEN 790: Geheime Wünsche – nur das Gruppenergebnis wird gezeigt, nichts wird gespeichert.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../web/geheim.js');

const areas = S.areasOf(require('../web/data/salzburg.json'));
const people = [{ name: '1', type: 'party' }, { name: '2', type: 'chill' }, { name: '3', type: 'sights' }];

test('Ergebnis: höchstens drei Viertel, nur Name und Gruppenwert', () => {
  const list = S.groupResult(areas, people);
  assert.equal(list.length, 3);
  for (const a of list) assert.deepEqual(Object.keys(a), ['name', 'total']);
  assert.ok(list[0].total >= list[1].total && list[1].total >= list[2].total);
});

test('Ein verdecktes Veto schließt Viertel aus, ohne es zu nennen', () => {
  const SM = globalThis.StayMatch, veto = [...people.slice(0, 2), { name: '3', type: 'sights', veto: ['party'] }];
  const allowed = new Set(areas.filter(a => !SM.vetoes(a.norm, veto, a.counts, a.nearest, 800).length).map(a => a.name));
  assert.ok(allowed.size < areas.length, 'Veto trifft kein Viertel');
  for (const a of S.groupResult(areas, veto)) assert.ok(allowed.has(a.name), a.name);
});

test('Eingaben werden nirgends gespeichert oder verschickt', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'geheim.js'), 'utf8').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|history\.|location\.(hash|href)/);
  assert.deepEqual([...src.matchAll(/fetch\(([^)]*)\)/g)].map(m => m[1]), ['`/data/${city}.json`', "'/twins.json'"]);
});
