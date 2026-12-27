// R6-498: Medien-Budget aus LUMINA-PROMPTS.md: jede Datei unter 150 KB (150 × 1024 Bytes), jedes Foto als WebP in zwei Breiten (JPG entfiel mit R6-428).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const media = path.join(__dirname, '..', 'web', 'media');
const LIMIT = 150 * 1024;
const list = (dir) => fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isFile() && /\.(jpe?g|png|webp)$/i.test(d.name)).map((d) => d.name);

test('web/media: keine Bilddatei über 150 KB (auch Stadtkacheln)', () => {
  const big = [media, path.join(media, 'staedte')].flatMap((dir) => list(dir).map((n) => [n, fs.statSync(path.join(dir, n)).size]))
    .filter(([, size]) => size > LIMIT).map(([n, size]) => `${n}: ${size} Bytes`);
  assert.deepEqual(big, []);
});

test('web/media: jedes Foto liegt als WebP in 640 und 1280 vor' /* JPG-Fallbacks mit R6-428 entfernt */, () => {
  const files = list(media);
  assert.ok(files.length >= 4, 'keine Fotos gefunden');
  const names = new Set(files.map((f) => f.replace(/-(640|1280)\.webp$/, '')));
  const want = [...names].flatMap((n) => ['640.webp', '1280.webp'].map((v) => `${n}-${v}`));
  // Beide Richtungen: nichts fehlt, und keine Datei mit anderem Namensmuster
  assert.deepEqual(files.sort(), want.sort());
});
