// Bars und Restaurants mit Website oder Öffnungszeiten zählen mehr als Einträge ohne alles
const test = require('node:test');
const assert = require('node:assert');
require('../web/core.js');
require('../web/i18n.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const sum = (cat, tags) => SM.scoreAreas([{ name: 'A', lat: 0, lon: 0 }], [{ lat: 0, lon: 0, cat, name: 'x', tags }])[0];
const norm = (cat, tags) => sum(cat, tags).norm[cat];

test('Qualität: Website oder Öffnungszeiten heben Bars, Clubs und Restaurants', () => {
  for (const cat of ['party', 'clubs', 'food']) {
    const bare = norm(cat, {});
    assert.ok(norm(cat, { website: 1 }) > bare, cat);
    assert.ok(norm(cat, { opening_hours: 'Mo-Su 10:00-22:00' }) > bare, cat);
  }
});

test('Qualität: „bis 2 Uhr offen“ zählt nicht zusätzlich, Anzahlen bleiben', () => {
  assert.equal(norm('party', { late: 1, website: 1 }), norm('party', { late: 1 }));
  assert.equal(sum('party', { website: 1 }).counts.party, 1);
  assert.equal(norm('shop', { website: 1 }), norm('shop', {}));
});

test('Vorab-Daten: Website wird zum Merker, Öffnungszeiten von Bars zählen mit', async () => {
  const D = await import('../scripts/city-data.mjs');
  const C = require('../shared/core.js');
  const row = o => C.FIELDS.map(f => o[f] ?? '');
  const { rows } = D.normalizeRows(C.FIELDS, [
    row({ lat: 1, lon: 1, amenity: 'bar', website: 'https://example.org' }),
    row({ lat: 1, lon: 1, amenity: 'pub', opening_hours: 'Mo-Su 18:00-01:00' }),
    row({ lat: 1, lon: 1, amenity: 'bar' }),
  ], [0, 0, 2, 2]);
  const i = C.FIELDS.indexOf('website');
  assert.deepEqual(rows.map(r => r[i]), [1, 1, '']);
  assert.deepEqual(D.normalizeRows(C.FIELDS, rows, [0, 0, 2, 2]).rows.map(r => r[i]), [1, 1, '']); // --reprocess wiederholbar
});
