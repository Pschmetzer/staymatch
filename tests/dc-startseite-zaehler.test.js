// Zähler „X Städte, Y Viertel bewertet“ auf den Startseiten stammt aus web/data, nicht aus der Hand.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const load = () => import('../scripts/build-city-pages.mjs');

test('Startseiten DE/EN nennen Städte und Viertel passend zu den Daten', async () => {
  const { rankCity, renderCounter } = await load();
  const dir = path.join(web, 'data');
  const items = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json')
    .map((f) => ({ r: rankCity(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) }));
  for (const [page, lang] of [['index.html', 'de'], ['en.html', 'en']]) {
    const html = fs.readFileSync(path.join(web, page), 'utf8');
    assert.ok(html.includes(`<!--zaehler-->${renderCounter(lang, items)}<!--/zaehler-->`), page);
  }
});

test('setCounter ohne Marker bricht ab statt still nichts zu tun', async () => {
  const { setCounter } = await load();
  assert.throws(() => setCounter('<p></p>', 'x'), /zaehler/);
});
