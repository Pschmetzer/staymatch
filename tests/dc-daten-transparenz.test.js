// B10: Stadtseiten nennen Quelle, Abrufdatum und verworfene Zeilen
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');

test('jede Stadtseite DE/EN hat die Transparenz-Tabelle', () => {
  for (const [dir, label] of [['staedte', 'Beim Abruf verworfene Zeilen'], ['en/cities', 'Rows discarded on download']]) {
    for (const f of fs.readdirSync(path.join(web, dir))) assert.ok(fs.readFileSync(path.join(web, dir, f), 'utf8').includes(label), f);
  }
});

test('buildCity hält verworfene Zeilen fest und behält sie beim Neuaufbereiten', async () => {
  const { buildCity } = await import('../scripts/city-data.mjs');
  const fields = ['lat', 'lon', 'place', 'name', 'amenity', 'leisure', 'tourism', 'historic', 'natural', 'railway', 'public_transport', 'shop', 'wikidata'];
  const row = (lat, amenity) => [lat, 13.4, '', 'x', amenity, '', '', '', '', '', '', '', ''];
  const meta = { t: 0, city: 'T', center: [52.5, 13.4], bbox: [52.4, 13.3, 52.6, 13.5], key: 't', dropped: 2 };
  const { data } = buildCity(meta, fields, [row(52.5, 'bar'), row(60, 'bar'), row(52.5, '')]);
  assert.deepEqual(data.dropped, { columns: 2, empty: 1, outside: 1 });
  assert.deepEqual(buildCity({ ...data, key: 't' }, data.fields, data.rows).data.dropped, data.dropped);
  assert.equal(buildCity({ ...meta, dropped: undefined }, fields, [row(52.5, 'bar')]).data.dropped, undefined);
});
