// R5-11: Die Karte fragt OSM-Kacheln erst nach Klick an (die IP geht sonst bei der ersten Suche an die OSM-Stiftung).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('app.js legt die Kachelschicht nur nach Klick an', () => {
  const js = read('web/app.js');
  assert.equal(js.split('tile.openstreetmap.org').length - 1, 1, 'genau eine Kachel-Adresse');
  const at = js.indexOf('tile.openstreetmap.org');
  const fn = js.lastIndexOf('function syncTileAsk', at);
  assert.ok(fn >= 0 && js.indexOf('function ensureMap') > at, 'Adresse steht in syncTileAsk, nicht in ensureMap');
  assert.match(js.slice(fn, at), /if \(!tilesOn/, 'ohne Zustimmung keine Kacheln');
  assert.match(js, /\$\('tileLoad'\)\.onclick = \(\) => \{ tilesOn = true;/);
});

for (const f of ['web/app.html', 'web/en/app.html']) {
  test(`${f}: Knopf zum Laden des Kartenbilds mit Hinweis auf die IP-Adresse`, () => {
    const h = read(f);
    assert.match(h, /<p class="hint" id="tileAsk"><button type="button" class="link" id="tileLoad">[^<]+<\/button>[^<]*(IP|IP-Adresse)[^<]*<\/p>/);
  });
}

test('Datenschutztexte sagen nicht mehr „immer“ für die Kacheln', () => {
  for (const f of ['PRIVACY.md', 'web/datenschutz.html']) assert.ok(!/Kacheln werden (<b>|\*\*)immer/.test(read(f)), f);
});
