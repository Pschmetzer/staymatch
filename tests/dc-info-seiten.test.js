// Info-Seiten aus scripts/info-pages.mjs: DE und EN vorhanden, in Sitemap und llms.txt, von der Hilfe aus erreichbar
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const read = f => fs.readFileSync(path.join(web, f), 'utf8');

test('Info-Seiten: je Sprache eine Seite, Sitemap, llms.txt, Link auf der Hilfe-Seite', async () => {
  const { INFO_PAGES } = await import('../scripts/info-pages.mjs');
  assert.ok(INFO_PAGES.length >= 1);
  const sm = read('sitemap.xml'), llms = read('llms.txt'), de = read('hilfe.html'), en = read('en/help.html');
  for (const p of INFO_PAGES) {
    for (const [file, url] of [[`${p.de.slug}.html`, `/${p.de.slug}`], [`en/${p.en.slug}.html`, `/en/${p.en.slug}`]]) {
      assert.ok(read(file).includes(`rel="canonical" href="https://staymatch.pro${url}"`), file);
      assert.ok(sm.includes(`<loc>https://staymatch.pro${url}</loc>`), url);
      assert.ok(llms.includes(`https://staymatch.pro${url}`), url);
    }
    assert.ok(de.includes(`href="/${p.de.slug}"`), p.de.slug);
    assert.ok(en.includes(`href="/en/${p.en.slug}"`), p.en.slug);
  }
});
