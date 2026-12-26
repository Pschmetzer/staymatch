// R6-510: eine Teilantwort von Overpass überschreibt keine gute Datei (MIN_ROWS und MIN_SHARE).
// Das echte Skript läuft in einer Kopie im Temp-Ordner; fetch ist durch eine Attrappe ersetzt, es gibt kein Netz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const C = require('../shared/core.js');

const root = path.join(__dirname, '..');

// n Restaurants rund um (50, 10) als Zeilen in der Reihenfolge von C.FIELDS
const rows = n => Array.from({ length: n }, (_, i) => {
  const v = { lat: String(50 + (i % 40) * 0.0002), lon: String(10 + Math.floor(i / 40) * 0.0002), amenity: 'restaurant', name: `Essen ${i}` };
  return C.FIELDS.map(f => v[f] || '');
});

// Temp-Kopie mit vorhandener Stadtdatei (oldRows Zeilen, 0 = keine) und einer Antwort mit newRows Zeilen
function run(t, oldRows, newRows) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-prefetch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const d of ['scripts', 'shared']) fs.cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
  const data = path.join(dir, 'web', 'data');
  fs.mkdirSync(data, { recursive: true });
  for (const f of fs.readdirSync(path.join(root, 'web'))) if (f.endsWith('.js')) fs.copyFileSync(path.join(root, 'web', f), path.join(dir, 'web', f));
  fs.copyFileSync(path.join(root, 'web', 'data', 'NOTICE.md'), path.join(data, 'NOTICE.md'));
  const file = path.join(data, 'testhausen.json');
  const geo = { city: 'Testhausen', center: [50, 10], bbox: [49.9, 9.9, 50.1, 10.1] };
  if (oldRows) fs.writeFileSync(file, JSON.stringify({ t: 1, ...geo, reduced: null, fields: C.FIELDS, rows: rows(oldRows) }));
  const before = oldRows ? fs.readFileSync(file, 'utf8') : null;
  const tsv = ['@lat\t@lon\t' + C.FIELDS.slice(2).join('\t'), ...rows(newRows).map(r => r.join('\t'))].join('\n') + '\n';
  const fake = path.join(dir, 'fake-fetch.mjs');
  // Ohne alte Datei sucht das Skript den Ort zuerst bei Nominatim
  const hit = [{ lat: '50', lon: '10', boundingbox: ['49.9', '50.1', '9.9', '10.1'], display_name: 'Testhausen', importance: 0.6 }];
  fs.writeFileSync(fake, `globalThis.fetch = async u => String(u).includes('nominatim')
    ? { ok: true, status: 200, json: async () => (${JSON.stringify(hit)}) }
    : { ok: true, status: 200, text: async () => ${JSON.stringify(tsv)} };\n`);
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(fake).href, path.join(dir, 'scripts', 'prefetch-cities.mjs'), 'testhausen'],
    { encoding: 'utf8', timeout: 60000, env: { ...process.env, TMPDIR: dir, TEMP: dir, TMP: dir } });
  return { status: r.status, err: r.stderr, before, after: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null, data };
}

test('unter MIN_ROWS: die gute Datei bleibt Byte für Byte, Exit 1', async t => {
  const { MIN_ROWS } = await import('../scripts/city-data.mjs');
  const r = run(t, 1000, MIN_ROWS - 1);
  assert.match(r.err, /Minimum/);
  assert.equal(r.status, 1);
  assert.equal(r.after, r.before);
  assert.deepEqual(fs.readdirSync(r.data).sort(), ['NOTICE.md', 'testhausen.json']);
});

test('genug Zeilen, aber viel weniger als bisher: die gute Datei bleibt', async t => {
  const { MIN_ROWS, MIN_SHARE } = await import('../scripts/city-data.mjs');
  const n = MIN_ROWS + 50, old = Math.ceil(n / MIN_SHARE) + 100;
  const r = run(t, old, n);
  assert.match(r.err, /Teilantwort/);
  assert.equal(r.status, 1);
  assert.equal(r.after, r.before);
});

test('unter MIN_ROWS ohne alte Datei: es entsteht keine', async t => {
  const { MIN_ROWS } = await import('../scripts/city-data.mjs');
  const r = run(t, 0, MIN_ROWS - 1);
  assert.match(r.err, /Minimum/);
  assert.equal(r.after, null);
});

test('Gegenprobe: eine vollständige Antwort wird geschrieben', t => {
  const r = run(t, 1000, 1000);
  assert.notEqual(r.after, r.before, r.err);
});
