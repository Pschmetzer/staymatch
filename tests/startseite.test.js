// Startseite (index.html, en.html): gleiche Struktur, FAQ-Auszeichnung passt zu den sichtbaren Fragen, alle Bilder vorhanden.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const pages = { de: 'index.html', en: 'en.html' };
const read = (f) => fs.readFileSync(path.join(web, f), 'utf8');

for (const [lang, file] of Object.entries(pages)) {
  const html = read(file);

  // FAQPage-JSON-LD gegen sichtbare Fragen: per DOM in tests/r7-startseite.test.js

  test(`${file}: alle eingebundenen Bilder liegen in web/`, () => {
    const refs = new Set([...html.matchAll(/(?:src|srcset)="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((s) => s.trim().split(' ')[0])));
    for (const r of refs) if (!/^(https?:|data:)/.test(r)) assert.ok(fs.existsSync(path.join(web, r.replace(/^\//, ''))), `${file}: ${r} fehlt`);
  });

  test(`${file}: Städte-Links zeigen auf vorhandene Stadtseiten`, () => {
    for (const m of html.matchAll(/href="\/staedte\/([a-z-]+)"/g)) assert.ok(fs.existsSync(path.join(web, 'staedte', m[1] + '.html')), m[1]);
  });
}

test('index.html und en.html haben dieselben Abschnitte und Ziele', () => {
  const ids = (h) => [...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const anchors = (h) => [...h.matchAll(/href="(#[^"]+|\/staedte\/[^"]+|staymatch-plugin\.zip|(?:\/en)?\/app)"/g)].map((m) => m[1]);
  const de = read(pages.de), en = read(pages.en);
  assert.deepEqual(ids(en), ids(de));
  // Städtekacheln: deutsche Startseite → /staedte/<stadt>, englische → /en/cities/<stadt> (gleiche Städte, gleiche Reihenfolge)
  const cities = (h, re) => [...h.matchAll(re)].length;
  assert.equal(cities(en, /href="\/en\/cities\/[a-z-]+"/g), cities(de, /href="\/staedte\/[a-z-]+"/g));
  // /en/app ist auf der englischen Seite das Gegenstück zu /app (R7-230)
  const rest = (h) => anchors(h).filter((a) => !a.startsWith('/staedte/')).map((a) => a === '/en/app' ? '/app' : a);
  assert.deepEqual(rest(en), rest(de));
});

test('index.html und en.html: gleich viele Aufklapper, Karten, Bilder und Stadtkacheln (R6-496)', () => {
  // Gleiche T-Schlüssel prüft der R6-398-Test unten
  const de = read(pages.de), en = read(pages.en);
  for (const [what, re] of [['<details>', /<details\b/g], ['.f-Karten', /class="f(?: [^"]*)?"/g], ['<picture>', /<picture\b/g], ['Stadtkacheln', /class="city(?: [^"]*)?"/g]]) {
    const n = (h) => (h.match(re) || []).length;
    assert.ok(n(de) > 0, what + ': nichts gefunden');
    assert.equal(n(en), n(de), what);
  }
});

test('Städtekacheln mit Bild: alt nennt Stadt und KI-Bild, Linkname ohne Doppelung (R6-397)', () => {
  for (const [file, note] of [['index.html', 'Stadtstimmung (KI-Bild)'], ['en.html', 'city mood (AI image)']]) {
    const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'web', file), 'utf8');
    const tiles = [...html.matchAll(/<a class="city" [^>]*><img [^>]*alt="([^"]*)"[^>]*><span( aria-hidden="true")?>([^<]+)<\/span>/g)];
    assert.ok(tiles.length >= 10, file);
    for (const [, alt, hidden, name] of tiles) { assert.equal(alt, `${name}, ${note}`, file); assert.ok(hidden, name); }
  }
});

test('DE und EN teilen ein Startseiten-Skript mit denselben Textschlüsseln (R6-398)', () => {
  const fs = require('node:fs'), path = require('node:path');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
  for (const f of ['index.html', 'en.html']) assert.match(read(f), /<script src="home-page\.js"><\/script>/, f);
  const T = new Function('document', read('home-page.js').split('  const $ = ')[0] + '; return T;');
  const de = T({ documentElement: { lang: 'de' } }), en = T({ documentElement: { lang: 'en' } });
  assert.deepEqual(Object.keys(en), Object.keys(de));
  assert.notEqual(de.copy, en.copy);
});

test('Englische Datenschutz-Kurzfassung ist verlinkt und nennt dieselben Städte (R6-399)', () => {
  const fs = require('node:fs'), path = require('node:path');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
  const en = read('en/privacy.html');
  assert.match(en, /<html lang="en">/);
  assert.ok(en.includes('href="/datenschutz"'), 'Verweis auf die maßgebliche deutsche Fassung');
  for (const f of ['en.html', 'datenschutz.html', 'en/cities.html', 'en/cities/rome.html']) assert.ok(read(f).includes('href="/en/privacy"'), f);
  const cities = fs.readdirSync(path.join(__dirname, '..', 'web', 'staedte')).filter((f) => f.endsWith('.html')).length;
  assert.ok(en.includes(`${cities} cities are preloaded`), 'Städtezahl');
});

test('en.html: Links auf deutschsprachige Ziele tragen hreflang="de" (R7-394)', () => {
  const links = [...read('en.html').matchAll(/<a\b[^>]*>/g)].map((m) => m[0])
    .filter((a) => /\shref="\/(datenschutz|impressum|app|staedte)(?=["/?#])/.test(a));
  assert.ok(links.length >= 4, 'Links gefunden');
  for (const a of links) assert.match(a, /\shreflang="de"/, a);
});

test('Footer führt zu Städten, Neuigkeiten, Fehlermeldung und Sicherheit (R6-392)', () => {
  const repo = 'https://github.com/Pschmetzer/staymatch';
  for (const [file, cities] of [['index.html', '/staedte'], ['en.html', '/en/cities']]) {
    const footer = read(file).split('<footer>')[1].split('</footer>')[0];
    for (const href of [cities, '/neu', `${repo}/issues/new?template=fehler.yml`, `${repo}/blob/main/SECURITY.md`]) {
      assert.ok(footer.includes(`href="${href}"`), `${file}: ${href} fehlt im Footer`);
    }
  }
  for (const f of ['staedte.html', 'en/cities.html', 'neu.html', '../SECURITY.md', '../.github/ISSUE_TEMPLATE/fehler.yml']) {
    assert.ok(fs.existsSync(path.join(web, f)), `${f} fehlt`);
  }
});
