// IDEEN 765: Nominatim-Fehler wiederholen statt die Stadt zu überspringen. Mit gestelltem fetch und ohne Wartezeit.
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

// plan: je Aufruf von Nominatim ein Schritt ('netz' | 'json' | Statuscode | 'ok'), der letzte gilt für alle weiteren
function run(plan) {
  const stub = `
const plan = ${JSON.stringify(plan)};
let n = 0;
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => realTimeout(fn, 0, ...a);
globalThis.fetch = async (url) => {
  if (!String(url).includes('nominatim')) return { ok: true, status: 200, text: async () => '@lat\\n' };
  const step = plan[Math.min(n++, plan.length - 1)];
  console.log('NOMINATIM ' + n);
  if (step === 'netz') throw new TypeError('fetch failed');
  if (step === 'json') return { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected end of JSON input'); } };
  if (step !== 'ok') return { ok: false, status: step };
  return { ok: true, status: 200, json: async () => [{ addresstype: 'city', lat: '50', lon: '10', importance: 0.8, display_name: 'Testort', boundingbox: ['49.99', '50.01', '9.99', '10.01'] }] };
};`;
  const r = spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(stub),
    path.join(__dirname, '..', 'scripts', 'prefetch-cities.mjs'), '--dry-run', 'Testort-gibt-es-nicht'], { encoding: 'utf8', timeout: 30000 });
  return { calls: (r.stdout.match(/NOMINATIM /g) || []).length, out: r.stdout + r.stderr };
}

test('Netzfehler, kaputtes JSON, 429 und 503: danach klappt es, die Stadt wird nicht übersprungen', () => {
  const r = run(['netz', 'json', 429, 503, 'ok']);
  assert.equal(r.calls, 5, r.out);
  assert.doesNotMatch(r.out, /Nominatim nicht erreichbar/);
});

test('Dauerhaft kaputt: nach 5 Versuchen Fehler mit letzter Ursache', () => {
  const r = run(['netz']);
  assert.equal(r.calls, 5, r.out);
  assert.match(r.out, /Nominatim nicht erreichbar \(5 Versuche, zuletzt: fetch failed\)/);
});

test('403 wird nicht wiederholt', () => {
  const r = run([403]);
  assert.equal(r.calls, 1, r.out);
  assert.match(r.out, /Nominatim antwortet 403/);
});
