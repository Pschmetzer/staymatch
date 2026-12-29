// R7-424: --dry-run holt und prüft, schreibt nichts und hält die Pause zwischen zwei Städten ein
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const data = path.join(root, 'web', 'data');

test('prefetch --dry-run: Bericht, keine Änderung an web/data, Pause zwischen den Städten', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-dry-'));
  const preload = path.join(dir, 'preload.cjs');
  // Netz und Wartezeiten ersetzen: 300 Cafés mitten in der gefragten Suchfläche, setTimeout läuft sofort und wird protokolliert
  fs.writeFileSync(preload, `
    const C = require(${JSON.stringify(path.join(root, 'shared', 'core.js'))});
    const real = global.setTimeout;
    global.setTimeout = (fn, ms, ...a) => { if (ms >= 1000) console.log('PAUSE ' + ms); return real(fn, 0, ...a); };
    global.fetch = async (url, o) => {
      // Höhenkacheln: flaches Gelände (die Städte haben die Spalte slope, ohne Höhen bräche der Lauf ab)
      if (String(url).endsWith('.hgt.gz')) return { ok: true, status: 200, arrayBuffer: async () => require('node:zlib').gzipSync(Buffer.alloc(1201 * 1201 * 2)) };
      // Sonst nur die Hauptabfrage beantworten: Grenze und Zusatzdaten dürfen ausfallen, ohne den Lauf zu kippen
      if (!o || !String(o.body).startsWith('data=' + encodeURIComponent('[out:csv'))) return { ok: false, status: 500, text: async () => '' };
      const [s, w, n, e] = decodeURIComponent(o.body).match(/\\((-?[\\d.]+),(-?[\\d.]+),(-?[\\d.]+),(-?[\\d.]+)\\)/).slice(1).map(Number);
      const row = i => C.FIELDS.map(f => f === 'lat' ? (s + n) / 2 : f === 'lon' ? (w + e) / 2 : f === 'amenity' ? 'cafe' : f === 'name' ? 'Cafe ' + i : '').join('\\t');
      const text = '@lat\\n' + Array.from({ length: 300 }, (_, i) => row(i)).join('\\n') + '\\nkaputt\\n';
      return { ok: true, status: 200, text: async () => text };
    };
  `);
  const snapshot = () => [...fs.readdirSync(data, { recursive: true }).map(f => path.join(data, f)).filter(f => fs.statSync(f).isFile()).sort(), path.join(root, 'scripts', 'cities.json')]
    .map(f => f + '\n' + fs.readFileSync(f, 'utf8'));
  const before = snapshot();
  const r = spawnSync(process.execPath, ['--require', preload, path.join(root, 'scripts', 'prefetch-cities.mjs'), '--dry-run', '--force', 'salzburg', 'palma'],
    { encoding: 'utf8', env: { ...process.env, TMPDIR: dir } }); // Kachel-Zwischenspeicher nicht im echten Temp-Ordner
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\| salzburg \|[\s\S]*\| palma \|/);
  assert.match(r.stderr, /1 Zeilen mit falscher Spaltenzahl/);
  assert.deepEqual(r.stdout.match(/PAUSE 30000/g), ['PAUSE 30000']);
  assert.deepEqual(snapshot(), before);
});
