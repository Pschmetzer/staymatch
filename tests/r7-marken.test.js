// R7-363: Wo „nicht mit Airbnb verbunden“ steht, stehen auch die Markenhinweise für Airbnb und Chrome.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const read = (f) => fs.readFileSync(path.join(web, f), 'utf8');
const html = (dir) => fs.readdirSync(path.join(web, dir)).filter((f) => f.endsWith('.html')).map((f) => path.join(dir, f));

test('Markenhinweise auf allen Seiten mit Airbnb-Abgrenzung', () => {
  const de = ['index.html', 'app.html', 'impressum.html', 'datenschutz.html', ...html('staedte')];
  const en = ['en.html', 'en/app.html', 'en/privacy.html', ...html('en/cities')];
  for (const f of de) assert.ok(read(f).includes('Airbnb ist eine Marke der Airbnb, Inc., Chrome eine Marke der Google LLC.'), f);
  for (const f of en) assert.ok(read(f).includes('Airbnb is a trademark of Airbnb, Inc., Chrome a trademark of Google LLC.'), f);
});
