// R7-663: Das dokumentierte Schema passt zum JSON-Export und zum Import.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../extension/i18n.js');
require('../extension/strings.js');
require('../extension/import.js');

const I = globalThis.StayMatchImport;
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extension', 'merkliste.schema.json'), 'utf8'));

// Kleiner Prüfer für genau die Schlüsselwörter, die das Schema benutzt (keine Abhängigkeit nötig)
function check(s, v, at = '$') {
  if (s.$ref) return check(schema.$defs[s.$ref.split('/').pop()], v, at);
  const type = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
  if (s.type && ![].concat(s.type).includes(type)) return [`${at}: ${type}`];
  if ('const' in s && v !== s.const) return [`${at}: ${v}`];
  if (s.pattern && !new RegExp(s.pattern).test(v)) return [`${at}: ${v}`];
  if (type === 'array') return s.items ? v.flatMap((x, i) => check(s.items, x, `${at}[${i}]`)) : [];
  if (type !== 'object') return [];
  const missing = (s.required || []).filter(k => !(k in v)).map(k => `${at}.${k} fehlt`);
  return missing.concat(Object.entries(v).flatMap(([k, x]) => {
    const sub = s.properties?.[k] || s.additionalProperties;
    return sub ? check(sub, x, `${at}.${k}`) : [];
  }));
}

const listings = {
  123: {
    id: '123', title: 'Loft', url: 'https://www.airbnb.de/rooms/123', rating: 4.9, lat: null, pricePerNight: 90, currency: '€', vote: 1, schema: I.SCHEMA,
    note: 'privat', tags: ['Plan A'], hints: [{ key: 'noise', positive: false, n: 2 }], lastMinute: true,
    priceHistory: [{ t: 1, p: 90, c: '€', ci: null, n: null }], booked: { at: 1, why: ['ruhig'], cancel: null },
  },
};
const trip = { savedAt: 1, city: 'Wien', people: [{ name: 'A', type: 'chill' }], areas: [] };
// wie exportJson in popup.js und options.js
const file = (ls, tr, extra = {}) => JSON.parse(JSON.stringify({ format: I.FORMAT, version: I.EXPORT_VERSION, exportedAt: new Date().toISOString(), listings: ls, trip: tr, ...extra }));

test('R7-663: volle und bereinigte Sicherung erfüllen das Schema', () => {
  assert.deepEqual(check(schema, file(I.dropReviews(listings), trip, { friendLikes: { 123: ['B'] } })), []);
  assert.deepEqual(check(schema, file(I.sanitizeListings(listings), I.sanitizeTrip(trip))), []);
  assert.deepEqual(check(schema, file({}, null)), []);
});

test('R7-663: Prüfer lehnt falsche Dateien ab', () => {
  assert.notDeepEqual(check(schema, { format: 'x', version: 1, listings: {} }), []);
  assert.notDeepEqual(check(schema, file({ 1: { title: 'ohne id' } }, null)), []);
});

test('R7-663: Kennung, Version und alle Import-Felder stehen im Schema', () => {
  assert.equal(schema.properties.format.const, I.FORMAT);
  assert.equal(schema.properties.version.const, I.EXPORT_VERSION);
  const have = Object.keys(schema.$defs.listing.properties);
  assert.deepEqual(Object.keys(I.LISTING_FIELDS).filter(k => !have.includes(k)), []);
});

// JSON.parse schluckt doppelte Schlüssel still; Mozillas Linter lehnt das Firefox-Paket damit ab
test('Schema ohne doppelte Schlüssel', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'extension', 'merkliste.schema.json'), 'utf8');
  const stack = [], doubled = [];
  for (const [tok, colon] of text.matchAll(/"(?:\\.|[^"\\])*"(\s*:)?|[{}]/g)) {
    if (tok === '{') stack.push(new Set());
    else if (tok === '}') stack.pop();
    else if (colon) { const key = tok.slice(0, -colon.length), seen = stack.at(-1); if (seen.has(key)) doubled.push(key); seen.add(key); }
  }
  assert.deepEqual(doubled, []);
});
