// Hero-Demo-Video auf beiden Startseiten
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const WEB = path.join(__dirname, '..', 'web');
for (const [page, video] of [['index.html', 'hero.mp4'], ['en.html', 'hero-en.mp4']]) {
  test(`${page}: Demo-Video im Hero lädt erst auf Klick und ist beschriftet`, () => {
    const html = fs.readFileSync(path.join(WEB, page), 'utf8');
    const hero = html.slice(html.indexOf('<header class="hero"'), html.indexOf('</header>'));
    const tag = hero.match(/<video[^>]*>/)?.[0] || '';
    assert.match(tag, /preload="none"/);
    assert.match(tag, /aria-label="[^"]+"/);
    assert.doesNotMatch(tag, /autoplay/);
    assert.ok(hero.includes(`media/demo/${video}`));
    assert.ok(fs.statSync(path.join(WEB, 'media', 'demo', video)).size < 400_000);
  });
}
