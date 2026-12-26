// Gruppenwertung: Nash (dc-task:4246448589) und weitere Regeln
const test = require('node:test');
const assert = require('node:assert/strict');
const SM = (require('../web/scoring.js'), globalThis.StayMatch);
require('../web/insights.js');
const people = n => Array.from({ length: n }, (_, i) => ({ name: 'P' + i }));
test.afterEach(() => SM.setMode(''));

test('Nash: Unglück wird stärker bestraft als im Schnitt, aber alle zählen', () => {
  SM.setMode('nash');
  assert.equal(SM.combine([64, 64], people(2)).total, 64);
  assert.equal(SM.combine([100, 25], people(2)).total, 50); // Schnitt wäre 63
  assert.ok(SM.combine([100, 100, 25], people(3)).total > SM.combine([100, 25, 25], people(3)).total);
  assert.equal(SM.combine([0, 0], people(2)).total, 0);
});

test('Standard bleibt 60 % unzufriedenste Person und 40 % Schnitt; unbekannte Rechenart zählt als Standard', () => {
  SM.setMode('quatsch');
  assert.equal(SM.getMode(), '');
  assert.equal(SM.combine([100, 25], people(2), 0.6).total, 40);
});

test('Nash: Teilen-Link behält die Rechenart, Fairness-Streifen entfällt', () => {
  SM.setMode('nash');
  const st = { c: 'Wien', fairness: 0.6, people: [{ name: 'A', type: 'chill' }], wishes: [] };
  assert.equal(SM.shareDecode(SM.shareEncode(st)).mode, 'nash');
  const areas = [{ group: { scores: [80, 20] } }];
  assert.deepEqual(globalThis.StayMatchInsights.fairnessBands(areas, people(2)), []);
  SM.setMode('');
  assert.equal(SM.shareDecode(SM.shareEncode(st)).mode, '');
});

test('Gleicher Gesamtwert: Leximin entscheidet (schwächste, dann zweitschwächste Person)', () => {
  const area = (name, total, scores) => ({ name, group: { total, scores } });
  const names = l => SM.sortAreas(l, 'fair').map(a => a.name);
  assert.deepEqual(names([area('A', 60, [40, 50, 90]), area('B', 60, [70, 40, 70])]), ['B', 'A']); // gleich schwach, B hat die bessere Zweitschwächste
  assert.deepEqual(names([area('A', 60, [30, 80]), area('B', 60, [50, 60])]), ['B', 'A']);
  assert.deepEqual(names([area('A', 61, [10, 90]), area('B', 60, [60, 60])]), ['A', 'B']); // der Gesamtwert geht vor
});

test('Abnehmender Nutzen: unten zählt ein Zugewinn mehr als oben; bei Gleichen bleibt der Wert', () => {
  SM.setMode('dim');
  assert.equal(SM.combine([70, 70], people(2), 0.6).total, 70);
  const gain = (from, to) => SM.combine([to, 90], people(2), 0).total - SM.combine([from, 90], people(2), 0).total;
  assert.ok(gain(20, 40) > gain(70, 90));
  assert.ok(SM.combine([50, 50], people(2), 0).total > SM.combine([100, 0], people(2), 0).total);
});

test('„Mir egal“: zählt nur im Schnitt, nicht ins Minimum', () => {
  const ppl = [{ name: 'A', type: 'chill' }, SM.cleanPerson({ name: 'B', type: 'chill', kind: 'easy' })];
  assert.equal(SM.combine([80, 20], ppl, 1).total, 80);
  assert.equal(SM.combine([80, 20], ppl, 0).total, 50);
  assert.equal(SM.combine([80, 20], [ppl[1], ppl[1]], 1).total, 50); // alle „egal“: Schnitt
  SM.setMode('nash');
  assert.equal(SM.combine([80, 20], ppl).total, 63); // 20 wird zum Schnitt angehoben
});

test('„Mir egal“: Auswahl, Text und Teilen-Link behalten den Typ; eigene Regler heben ihn auf', () => {
  const p = { name: 'B', type: 'party', type2: 'chill' };
  SM.setType(p, 'easy');
  assert.equal(SM.typeKey(p), 'easy');
  assert.equal(p.type2, undefined);
  assert.equal(SM.typeKey({ ...p, custom: { food: 1 } }), 'chill');
  assert.equal(SM.parseGroup('Tom mir egal')[0].kind, 'easy');
  assert.equal(SM.parseGroup(SM.groupText([p]))[0].kind, 'easy');
  const st = { c: 'Wien', fairness: 0.6, people: [p], wishes: [] };
  assert.equal(SM.shareDecode(SM.shareEncode(st)).people[0].kind, 'easy');
  SM.setType(p, 'party');
  assert.equal(p.kind, undefined);
});

test('„Hauptsache günstig“: der Wert folgt der Preislage, nicht den Orten', () => {
  const geo = { lat: 0, lon: 0 };
  const areas = [{ lat: 0, lon: 0, norm: { food: 1, transit: 1 }, counts: {} }, { lat: 0, lon: 0.05, norm: {}, counts: {} }];
  SM.annotateCentre(areas, geo, 800);
  const p = SM.cleanPerson({ name: 'A', type: 'chill', kind: 'cheap' });
  const [centre, edge] = areas.map(a => SM.groupScore(a.norm, [p]).total);
  assert.ok(edge > centre, `${edge} > ${centre}`);
  const parts = SM.breakdown(areas[1].norm, SM.weightsOf(p), edge, p);
  assert.ok(parts.some(x => x.key === 'price'));
  assert.equal(SM.parseGroup('Ada hauptsache günstig')[0].kind, 'cheap');
  assert.equal(SM.parseGroup(SM.groupText([p]))[0].kind, 'cheap');
});

test('Flexibilität: die eigene Unzufriedenheit geht voll, halb oder gar nicht ins Minimum ein', () => {
  const at = flex => SM.combine([90, 20], [{ name: 'A' }, SM.cleanPerson({ name: 'B', flex })], 1).total;
  assert.deepEqual([at(undefined), at(0.5), at(1)], [20, 60, 90]);
  assert.equal(SM.cleanPerson({ name: 'B', flex: 7 }).flex, undefined);
  const st = { c: 'Wien', fairness: 0.6, people: [{ name: 'B', type: 'chill', flex: 0.5 }], wishes: [] };
  assert.equal(SM.shareDecode(SM.shareEncode(st)).people[0].flex, 0.5);
});

test('Teil-Aufenthalt: wer 2 von 4 Nächten da ist, zählt halb', () => {
  const tom = extra => [{ name: 'Ada' }, { name: 'Tom', nights: 2, ...extra }];
  assert.equal(SM.combine([80, 20], tom({ stay: 4 }), 0).total, 60); // (80 + 0,5·20) / 1,5
  assert.equal(SM.combine([80, 20], tom({ stay: 4 }), 1).total, 60); // Unzufriedenheit 80 zählt halb
  assert.equal(SM.combine([80, 20], tom({ stay: 2 }), 0).total, 50);
  assert.equal(SM.combine([80, 20], tom({}), 0).total, 50); // ohne Reisedaten zählt jede Person ganz
  assert.equal(SM.cleanPerson({ name: 'T', nights: 0 }).nights, undefined);
  const st = { c: 'Wien', fairness: 0.6, people: [{ name: 'Tom', type: 'chill', nights: 2 }], wishes: [] };
  assert.equal(SM.shareDecode(SM.shareEncode(st)).people[0].nights, 2);
});

test('Teilen-Link: Schlafenszeit und die neuen Angaben stehen nebeneinander', () => {
  const people = [{ name: 'A', type: 'chill', bed: 23, flex: 0.5, nights: 2, sea: true }, { name: 'B', type: 'chill', flex: 1 }, { name: 'C', type: 'chill', bed: 1 }, { name: 'D', type: 'chill', sea: true }];
  const out = SM.shareDecode(SM.shareEncode({ c: 'Wien', fairness: 0.6, people, wishes: [] })).people;
  assert.deepEqual(out.map(p => [p.bed, p.flex, p.nights, p.sea]), [[23, 0.5, 2, true], [undefined, 1, undefined, undefined], [1, undefined, undefined, undefined], [undefined, undefined, undefined, true]]);
});
