// Orte ohne eingetragene Viertel: Rückfall auf ein 1-km-Raster mit benannten Feldern.
const test = require('node:test');
const assert = require('node:assert');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const centre = { lat: 47, lon: 11 };
const at = (dy, dx, n, extra = {}) => Array.from({ length: n }, (_, i) => ({ lat: 47 + dy * 0.009 + i * 1e-5, lon: 11 + dx * 0.0132, cat: 'food', name: 'Gasthaus ' + i, tags: {}, ...extra }));

test('Raster: benennt Felder nach Sehenswertem, sonst nach Richtung; dünne Felder fallen weg', () => {
  const pois = [...at(0, 0, 8), { ...at(0, 0, 1)[0], cat: 'sights', name: 'Dom' }, ...at(1, 0, 5), ...at(0, -2, 4), ...at(3, 3, 2)];
  const a = SM.gridAreas(pois, centre);
  assert.deepStrictEqual(a.map(x => x.name), ['Rund um Dom', 'Norden, 1 km vom Zentrum', 'Westen, 2 km vom Zentrum']);
  assert.ok(a.every(x => x.grid));
  assert.ok(Math.abs(SM.distM(a[0], a[1]) - 1000) < 15, 'Felder sind 1 km groß');
  assert.deepStrictEqual(SM.gridAreas(at(0, 0, 2), centre), []);
});

test('Raster: doppelte Namen bleiben unterscheidbar, Airbnb sucht nach dem Ort statt nach dem Feldnamen', () => {
  const stop = { cat: 'transit', name: 'Bahnhof' };
  const a = SM.gridAreas([...at(0, 0, 4, stop), ...at(1, 0, 3, stop)], centre);
  assert.equal(new Set(a.map(x => x.name)).size, 2);
  const url = SM.airbnbUrl({ lat: 47, lon: 11, name: '', city: 'Hall' });
  assert.match(url, /\/s\/Hall\/homes\?/);
});

test('buildData: ohne eingetragene Viertel kommt das Raster, ohne Zentrum bleibt es wie bisher', () => {
  const rows = at(0, 0, 4).map(p => ({ lat: p.lat, lon: p.lon, amenity: 'restaurant', name: p.name }));
  const d = SM.buildData(rows, centre);
  assert.equal(d.grid, true);
  assert.equal(d.areas.length, 1);
  assert.equal(SM.buildData(rows).grid, false);
  assert.match(SM.gridNote(true), /1 × 1 km/);
  assert.deepStrictEqual([SM.gap(true, 800), SM.gap(false, 800), SM.gap(false, 1000)], [900, 1200, 1500]);
});
