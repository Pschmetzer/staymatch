'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');

// Länge aus dem mvhd-Kasten der MP4-Datei (ohne ffprobe)
function seconds(file) {
  const b = fs.readFileSync(file), i = b.indexOf('mvhd');
  assert.ok(i > 0, 'mvhd fehlt');
  const v1 = b[i + 4] === 1;
  return v1 ? Number(b.readBigUInt64BE(i + 28)) / b.readUInt32BE(i + 24) : b.readUInt32BE(i + 20) / b.readUInt32BE(i + 16);
}

for (const [page, suffix] of [['index.html', ''], ['en.html', '-en']]) {
  test(`${page}: Demo-Video im Hero, 15–20 s, mit Vorschaubild und Beschreibung`, () => {
    const html = fs.readFileSync(path.join(web, page), 'utf8');
    const hero = html.slice(html.indexOf('<header class="hero"'), html.indexOf('</header>'));
    const video = hero.match(/<video [^>]*>/)?.[0];
    assert.ok(video, 'Video im Hero fehlt');
    assert.match(video, /aria-label="[^"]{40,}"/);
    assert.ok(!/autoplay/.test(video), 'startet nicht von selbst');
    assert.match(video, new RegExp(`poster="media/demo/hero${suffix}\\.webp"`));
    assert.ok(fs.existsSync(path.join(web, `media/demo/hero${suffix}.webp`)));
    const s = seconds(path.join(web, `media/demo/hero${suffix}.mp4`));
    assert.ok(s >= 15 && s <= 20, `Länge ${s} s`);
  });
}
