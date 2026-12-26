// Live-Suche und Vorabladen schicken die Sprache gleich (Parameter), sonst passen die Aliase im Index nicht.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, search, hasDom } = require('./helpers/app-dom.js');
const skip = !hasDom && 'jsdom fehlt (npm ci --prefix tests)';

test('Ortssuche: Sprache als accept-language-Parameter, ohne eigenen Header', { skip }, async () => {
  const seen = [];
  const w = bootApp({ fetch: async (u, opt) => { if (u.includes('nominatim')) seen.push([u, opt.headers]); return undefined; } });
  await search(w, 'Kleinstadt ohne Vorabdaten');
  assert.ok(seen.length);
  assert.match(seen[0][0], /&accept-language=de&/);
  assert.equal(seen[0][1], undefined);
});
