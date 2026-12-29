// R6-484: og:url ist die canonical-Adresse, og:image liegt auf staymatch.pro als Datei vor, mit den angegebenen Maßen (Vorschaubild: 1200×630).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pages, web, BASE } = require('./helpers/seiten.js');

// Maße aus dem Dateikopf (PNG: IHDR, JPEG: erster SOF-Block)
function size(file) {
  const b = fs.readFileSync(file);
  if (b.toString('latin1', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  assert.equal(b.readUInt16BE(0), 0xffd8, `${file}: weder PNG noch JPEG`);
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) {
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  }
  assert.fail(`${file}: keine Maße gefunden`);
}

test('og:url = canonical, og:image absolut, vorhanden, mit richtigen Maßen', () => {
  let checked = 0;
  for (const p of pages()) {
    const url = p.meta('property', 'og:url'), image = p.meta('property', 'og:image');
    if (!url && !image) continue;
    checked++;
    assert.equal(url, p.canonical, `${p.file}: og:url`);
    assert.ok(image?.startsWith(BASE + '/'), `${p.file}: og:image ${image}`);
    const rel = image.slice(BASE.length + 1);
    assert.ok(fs.existsSync(path.join(web, rel)), `${p.file}: ${rel} fehlt`);
    if (/\.webp$/.test(rel)) continue; // Stadtfotos: eigene Maße, hier zählt nur, dass sie da sind
    const real = size(path.join(web, rel));
    if (/^og(-[a-z]+)?\.(png|jpg)$/.test(rel)) assert.deepEqual(real, [1200, 630], `${p.file}: ${rel}`);
    const declared = ['og:image:width', 'og:image:height'].map(k => p.meta('property', k));
    if (declared[0]) assert.deepEqual(declared.map(Number), real, `${p.file}: og:image:width/height`);
  }
  assert.ok(checked > 40, `nur ${checked} Seiten geprüft`);
});
