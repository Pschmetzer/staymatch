const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// R6-425: Jede Stadtkachel der Startseite bietet neben 680 px eine 340-px-Fassung an
const web = path.join(__dirname, '..', 'web');

for (const file of ['index.html', 'en.html']) {
  test(`${file}: Stadtkacheln mit srcset und sizes`, () => {
    const imgs = [...fs.readFileSync(path.join(web, file), 'utf8').matchAll(/<a class="city"[^>]*>(<img [^>]*>)/g)].map((m) => m[1]);
    assert.ok(imgs.length > 0);
    for (const img of imgs) {
      const name = /src="media\/staedte\/([a-z]+)\.webp"/.exec(img)[1];
      assert.ok(img.includes(`srcset="media/staedte/${name}-340.webp 340w, media/staedte/${name}.webp 680w"`), name);
      assert.match(img, /sizes="[^"]+"/);
      assert.ok(fs.existsSync(path.join(web, 'media', 'staedte', `${name}-340.webp`)), name);
    }
  });
}
