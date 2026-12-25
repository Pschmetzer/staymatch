// R7-732: Daten-Tagebuch je Stadt (scripts/city-diary.mjs)
const test = require('node:test');
const assert = require('node:assert/strict');

const fields = ['lat', 'lon', 'place', 'name', 'amenity', 'tourism'];
const file = (t, rows, extra = {}) => ({ t, city: 'Barcelona', queryHash: 'a', fields, rows, ...extra });
const bar = (name, lat = 41.4, amenity = 'bar') => [lat, 2.17, '', name, amenity, ''];
const load = () => import('../scripts/city-diary.mjs');

test('Tagebuch: neue und verschwundene Orte mit Namen; kleine Verschiebung und Doppel zählen nicht', async () => {
  const { diffCity, renderDiary } = await load();
  const a = file(Date.UTC(2026, 0, 1), [bar('Alt'), bar('Bleibt'), bar('Zu', 41.41, 'cafe'), bar('', 41.42)]);
  const b = file(Date.UTC(2026, 1, 1), [bar('Neu'), bar('Bleibt', 41.4002), bar('Alt'), bar('Alt', 41.4001), bar('', 41.43)]);
  const d = diffCity(a, b);
  assert.deepEqual(d.groups, [{ key: 'bars', added: ['Neu'], gone: [] }, { key: 'cafes', added: [], gone: ['Zu'] }]);
  const md = renderDiary(d);
  assert.match(md, /Was sich in Barcelona in OpenStreetMap geändert hat \(01\.01\.2026 bis 01\.02\.2026\)/);
  assert.match(md, /Neu in OpenStreetMap \(1\): Neu/);
  assert.match(renderDiary(d, 'en'), /No longer listed \(1\): Zu/);
});

test('Tagebuch: ohne alten Stand oder bei geänderter Abfrage kein Beitrag', async () => {
  const { diffCity, renderDiary } = await load();
  const a = file(1, [bar('A')]), b = file(2, [bar('B')], { queryHash: 'b' });
  assert.equal(diffCity(null, a).reason, 'first');
  assert.equal(diffCity(a, b).reason, 'query');
  assert.equal(diffCity(a, a).reason, 'time');
  assert.equal(renderDiary(diffCity(a, b)), '');
});

test('Tagebuch: Namen aus OSM bleiben reiner Text, lange Listen werden gekürzt', async () => {
  const { diffCity, renderDiary } = await load();
  const rows = [bar('@jemand [x](https://evil.test)'), ...Array.from({ length: 12 }, (_, i) => bar(`Bar ${i}`, 41.5 + i / 100))];
  const md = renderDiary(diffCity(file(1, []), file(2, rows)));
  assert.ok(!md.includes('@jemand') && !md.includes('[x](') && !md.includes('https://evil'));
  assert.match(md, /und 5 weitere/);
});
