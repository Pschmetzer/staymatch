// [dc-task:0679384911] Presse-Seite DE/EN mit Logo, Screenshots und Kurztext.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const read = f => fs.readFileSync(path.join(web, f), 'utf8');

test('Presse-Seiten: Logo, Screenshots, Kurztext; alle Dateien vorhanden, verlinkt und in der Sitemap', () => {
  for (const [f, url, home] of [['presse.html', '/presse', 'index.html'], ['en/press.html', '/en/press', 'en.html']]) {
    const html = read(f);
    assert.match(html, /id="kurztext"/);
    assert.match(html, /href="\/favicon\.svg" download/);
    assert.ok([...html.matchAll(/<img [^>]*src="\/media\/demo\/[^"]+" [^>]*alt="[^"]+"/g)].length >= 2, f);
    for (const [, file] of html.matchAll(/(?:src|href)="\/((?:media\/[^"]+|favicon\.svg|apple-touch-icon\.png|og[^"]*\.jpg))"/g)) assert.ok(fs.existsSync(path.join(web, file)), file);
    assert.ok(read(home).includes(`href="${url}"`), home);
    assert.ok(read('sitemap.xml').includes(`<loc>https://staymatch.pro${url}</loc>`), url);
  }
});
