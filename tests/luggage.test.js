// IDEEN 786: Rollkoffer-Wert – Kopfsteinpflaster, Treppen und Steigung zwischen Bahnhof und Viertel.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../web/app-luggage.js');

const station = { lat: 50, lon: 10, name: 'Teststadt Hbf' }, area = { lat: 50.009, lon: 10 }; // rund 1 km nach Norden
const way = (tags, from, to, lon = 10) => ({ tags, geometry: [{ lat: from, lon }, { lat: to, lon }] });

test('Bahnhof: Hauptbahnhof vor näherem Halt, sonst der nächste', () => {
  const near = { lat: 50.008, lon: 10, name: 'Nordbahnhof' };
  assert.equal(L.pickStation([near, station], area).name, 'Teststadt Hbf');
  assert.equal(L.pickStation([near, { lat: 50, lon: 10, name: 'Südbahnhof' }], area).name, 'Nordbahnhof');
  assert.equal(L.pickStation([{ lat: 50, lon: 10, name: '' }], area), null);
});

test('Pflaster-Anteil und Treppen nur aus dem Korridor', () => {
  const f = L.surfaceFacts([
    way({ highway: 'footway', surface: 'sett' }, 50, 50.003),
    way({ highway: 'footway', surface: 'asphalt' }, 50.003, 50.009),
    way({ highway: 'steps' }, 50.004, 50.0041),
    way({ highway: 'footway', surface: 'sett' }, 50, 50.009, 10.01), // 700 m daneben
  ], station, area);
  assert.equal(f.steps, 1);
  assert.ok(Math.abs(f.share - 1 / 3) < 0.01, String(f.share));
  assert.equal(L.surfaceFacts([], station, area).share, null, 'ohne Angaben kein Anteil');
});

test('Steigung zählt in Gehrichtung; Wert sinkt mit Pflaster, Treppen und Anstieg', () => {
  const pts = L.samplePoints(station, area);
  assert.equal(pts.length, 8);
  assert.equal(pts[0].lat, station.lat);
  assert.ok(Math.abs(pts.at(-1).lat - area.lat) < 1e-9);
  assert.match(L.elevationUrl(pts), /^https:\/\/api\.open-meteo\.com\/v1\/elevation\?latitude=50\.00000,.*&longitude=10\.00000,/);
  assert.deepEqual(L.climbFacts([100, 120, 110], 200), { up: 20, grade: 20 });
  assert.equal(L.climbFacts(undefined, 200), null);
  assert.equal(L.luggageScore({ share: 0, steps: 0 }, { up: 5 }), 100);
  assert.equal(L.luggageScore({ share: null, steps: 0 }, null), 100);
  assert.ok(L.luggageScore({ share: 0.3, steps: 0 }, null) < 100);
  assert.ok(L.luggageScore({ share: 0.3, steps: 2 }, { up: 30 }) < L.luggageScore({ share: 0.3, steps: 2 }, { up: 5 }));
  assert.equal(L.luggageScore({ share: 1, steps: 50 }, { up: 200 }), 0);
});
