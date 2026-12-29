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

// Nominatim scheitert erst (Netz, 503, kaputtes JSON), dann klappt es; die Pausen laufen im Test ohne Wartezeit
const flaky = fails => `
const real = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => real(f, 0, ...a);
let n = 0;
globalThis.fetch = async (url, opt) => {
  if (String(url).includes('nominatim')) {
    n++;
    if (n <= ${fails}) {
      if (n % 3 === 1) throw new TypeError('fetch failed');
      if (n % 3 === 2) return { ok: false, status: 503 };
      return { ok: true, status: 200, json: async () => { throw new SyntaxError('kaputt'); } };
    }
    return { ok: true, status: 200, json: async () => [{ addresstype: 'city', lat: '50', lon: '10', importance: 0.8, display_name: 'Testort, Land', boundingbox: ['49.99', '50.01', '9.99', '10.01'] }] };
  }
  console.log('ABFRAGE ' + decodeURIComponent(opt.body));
  return { ok: true, status: 200, text: async () => '@lat\\n' };
};`;
const dry = stubCode => spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(stubCode),
  path.join(__dirname, '..', 'scripts', 'prefetch-cities.mjs'), '--dry-run', 'Testort-gibt-es-nicht'], { encoding: 'utf8', timeout: 30000 });

test('Prefetch: Nominatim-Fehler werden wiederholt statt die Stadt zu überspringen', () => {
  const r = dry(flaky(3));
  assert.match(r.stdout, /ABFRAGE/, r.stdout + r.stderr);
  assert.match(r.stderr, /fetch failed, neuer Versuch[\s\S]*Status 503, neuer Versuch[\s\S]*kaputt, neuer Versuch/);
});

test('Prefetch: bleibt Nominatim weg, scheitert die Stadt erst nach fünf Versuchen', () => {
  const r = dry(flaky(99));
  assert.match(r.stderr, /Nominatim nicht erreichbar \(5 Versuche/);
  assert.doesNotMatch(r.stdout, /ABFRAGE/);
});
