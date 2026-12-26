// Backlog IDEEN 634–643: Gewichtung von Personen und Orten im Viertel-Finder
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('IDEEN 634: „vielleicht dabei“ zählt halb, im Schnitt und beim Unzufriedensten', () => {
  assert.equal(SM.cleanPerson({ name: 'A', type: 'party', times: 0.5 }).times, 0.5);
  assert.equal(SM.cleanPerson({ name: 'A', type: 'party', times: 0.7 }).times, undefined);
  const sure = [{}, {}], maybe = [{}, { times: 0.5 }];
  assert.equal(SM.lowScore([80, 20], sure), 20);
  assert.equal(SM.lowScore([80, 20], maybe), 50);
  assert.equal(SM.lowScore([80, 20], [{ times: 0.5 }, { times: 0.5 }]), 20); // nur Unsichere: wie gewohnt
  const norm = Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, k === 'party' ? 1 : 0]));
  const a = { name: 'A', type: 'party' }, b = { name: 'B', type: 'chill' };
  assert.ok(SM.groupScore(norm, [a, { ...b, times: 0.5 }]).total > SM.groupScore(norm, [a, b]).total);
});

test('IDEEN 635: ein Paar ist ein Profil, zählt aber als zwei Gäste', () => {
  const pair = SM.cleanPerson({ name: 'A & B', type: 'party', pair: true }), c = { name: 'C', type: 'chill' };
  assert.equal(pair.pair, true);
  assert.equal(SM.heads([pair, c]), 3);
  const norm = Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, k === 'party' ? 1 : 0]));
  const twice = SM.groupScore(norm, [pair, c]), single = SM.groupScore(norm, [{ name: 'A', type: 'party' }, { name: 'B', type: 'party' }, c]);
  assert.equal(twice.total, single.total);
  assert.equal(SM.shareDecode(SM.shareEncode({ people: [pair, c], wishes: [], fairness: 0.6, form: {}, favs: [] })).people[0].pair, true);
  const trip = SM.tripOf({ city: 'Berlin', ppl: [pair, c], wishes: [], areas: [{ name: 'X', lat: 1, lon: 2, group: { total: 50, min: 40, scores: [60, 40] } }] });
  assert.equal(trip.people.length, 3);
  assert.deepEqual(trip.areas[0].scores, [60, 60, 40]);
  assert.equal(trip.areas[0].minName, 'C');
});

test('IDEEN 636: unter der Woche zählen Bars und Clubs weniger', () => {
  const p = { name: 'A', type: 'party' }, w = SM.weightsOf(p);
  assert.equal(SM.stayWeights(p, w, 2, '2026-06-05').party, w.party); // Fr + Sa
  assert.equal(SM.stayWeights(p, w, 3, '2026-06-01').party, 0.6); // Mo–Mi
  assert.equal(SM.stayWeights(p, w, 3, '2026-06-01').food, w.food);
  assert.equal(SM.stayWeights(p, w, 3, '').party, w.party);
  assert.match(SM.stayNote(3, '2026-06-01'), /Bars und Clubs weniger/);
  assert.equal(SM.stayNote(3, '2026-06-05'), '');
});

test('IDEEN 637/638: ein Club wiegt mindestens drei Bars, Fast Food höchstens halb', () => {
  assert.ok(SM.refFloor('party') / SM.refFloor('clubs') >= 3);
  assert.ok(require('../web/core.js').FAST_FOOD_WEIGHT <= 0.5);
});

test('IDEEN 639: ein Café zählt beim Chillen halb', () => {
  const sums = tags => SM.scoreAreas([{ name: 'X', lat: 50, lon: 10 }], [{ lat: 50, lon: 10, cat: 'chill', name: 'n', tags }])[0].sums.chill;
  assert.equal(sums({ amenity: 'cafe' }), sums({ leisure: 'park' }) / 2);
});

test('IDEEN 640: Badestellen und Strandbäder werden abgefragt und zählen als Strand', () => {
  const C = require('../web/core.js');
  assert.match(C.overpassQuery([0, 0, 1, 1]), /bathing_place\|beach_resort/);
  for (const leisure of ['bathing_place', 'beach_resort']) {
    assert.deepEqual(SM.categoriesOf({ leisure }), ['chill']);
    assert.ok(SM.beachDistance({ lat: 50, lon: 10 }, [{ lat: 50.001, lon: 10, cat: 'chill', tags: { leisure } }]));
  }
});

test('IDEEN 641: unbenannte Betriebe zählen halb, Spielplätze nicht', () => {
  const sum = (cat, tags, name) => SM.scoreAreas([{ name: 'X', lat: 50, lon: 10 }], [{ lat: 50, lon: 10, cat, name, tags }])[0].sums[cat];
  assert.equal(sum('party', { amenity: 'bar' }), sum('party', { amenity: 'bar' }, 'Eck') / 2);
  assert.equal(sum('kids', { leisure: 'playground' }), sum('kids', { leisure: 'playground' }, 'Wiese'));
});

test('IDEEN 642: ein leerer Bezirkspunkt weicht den enthaltenen Vierteln, ein belebter bleibt', () => {
  const C = require('../web/core.js');
  const at = (name, place, lat) => ({ name, place, lat, lon: 10 });
  const rows = [at('Bezirk', 'suburb', 50), at('Nord', 'quarter', 50.009), at('Süd', 'neighbourhood', 49.991)];
  const names = r => C.splitRows(r, SM.categoriesOf).areas.map(a => a.name);
  assert.deepEqual(names(rows), ['Nord', 'Süd']);
  assert.deepEqual(names(rows.slice(0, 2)), ['Bezirk', 'Nord']); // nur ein Teilviertel: Bezirk bleibt
  const bars = Array.from({ length: 30 }, (_, i) => ({ lat: 50, lon: 10, amenity: 'bar', name: 'B' + i }));
  assert.deepEqual(names([...rows, ...bars]), ['Bezirk', 'Nord', 'Süd']);
});

test('IDEEN 643: Verwaltungsgrenzen ergänzen fehlende Viertel, ohne Doppelte', () => {
  const C = require('../web/core.js');
  assert.match(C.overpassQuery([0, 0, 1, 1]), /relation\["boundary"="administrative"\]\["admin_level"~"\^\(9\|10\)\$"\]/);
  const rows = [{ name: 'Altstadt', place: 'quarter', lat: 50, lon: 10 }, { name: 'Altstadt', admin_level: '10', lat: 50.012, lon: 10 },
    { name: 'Nahebei', admin_level: '10', lat: 50.002, lon: 10 }, { name: 'Weststadt', admin_level: '9', lat: 50, lon: 9.95 }, { name: 'Gemeinde', admin_level: '8', lat: 50, lon: 9.9 }];
  assert.deepEqual(C.splitRows(rows, SM.categoriesOf).areas.map(a => a.name), ['Altstadt', 'Weststadt']);
});
