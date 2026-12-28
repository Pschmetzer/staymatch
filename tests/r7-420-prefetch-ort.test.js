// R7-420: Der Prefetch wählt den Ort wie die App (nur Reiseziele). Läuft mit --dry-run und gestelltem fetch, ohne Netz.
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

// Nominatim liefert zuerst eine Straße, dann die Stadt; Overpass protokolliert die Suchfläche und antwortet leer
const stub = `
const hit = (addresstype, lat, importance) => ({ addresstype, lat: String(lat), lon: '10', importance, display_name: addresstype + ' Testort, Land',
  boundingbox: [String(lat - 0.01), String(lat + 0.01), '9.99', '10.01'] });
globalThis.fetch = async (url, opt) => {
  if (String(url).includes('nominatim')) return { ok: true, status: 200, json: async () => [hit('road', 20, 0.9), hit('city', 50, 0.8)] };
  console.log('ABFRAGE ' + decodeURIComponent(opt.body));
  return { ok: true, status: 200, text: async () => '@lat\\n' };
};`;

test('Prefetch: eine Straße vor der Stadt wird übersprungen', () => {
  const r = spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(stub),
    path.join(__dirname, '..', 'scripts', 'prefetch-cities.mjs'), '--dry-run', 'Testort-gibt-es-nicht'], { encoding: 'utf8', timeout: 30000 });
  assert.match(r.stdout, /ABFRAGE .*\(49\.\d+,/s, r.stdout + r.stderr); // Suchfläche um die Stadt (50°), nicht um die Straße (20°)
  assert.doesNotMatch(r.stdout, /\(19\.\d+,/);
});
