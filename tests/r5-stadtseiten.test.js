// R5-166: Generator scripts/build-city-pages.mjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const gen = path.join(root, 'scripts', 'build-city-pages.mjs');

test('Stadtseiten sind aktuell (node scripts/build-city-pages.mjs --check)', () => {
  execFileSync(process.execPath, [gen, '--check'], { stdio: 'pipe' });
});

test('Stadtseite: Titel, canonical, ODbL-Hinweis, keine Fremdhosts außer OSM-Lizenzlinks', () => {
  const dir = path.join(root, 'web', 'staedte');
  const pages = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
  assert.ok(pages.length >= 9);
  for (const f of pages) {
    const h = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.match(h, /<title>Wo übernachten in .+\? Beste Viertel.+<\/title>/);
    assert.ok(h.includes(`rel="canonical" href="https://staymatch.pro/staedte/${f.replace('.html', '')}"`), f);
    assert.ok(h.includes('OpenStreetMap') && h.includes('ODbL'), f + ' ohne Quellenangabe');
    const n = (h.match(/<li><b>/g) || []).length; // kleine Städte (Salzburg) haben zu wenig Viertel mit Mindestabstand für volle 5
    assert.ok(n >= 20 && n <= 25, f + `: 5 Typen × bis zu 5 Viertel, gefunden ${n}`);
    assert.ok(![...h.matchAll(/<script[^>]*>/gi)].some(m => !m[0].includes('application/ld+json') && !m[0].includes('src="/theme-legal.js"')), f + ' nur JSON-LD und das eigene Theme-Skript');
    const hosts = new Set([...h.matchAll(/https?:\/\/([^/"' ]+)/g)].map(m => m[1]));
    for (const x of hosts) assert.ok(['staymatch.pro', 'opendatacommons.org', 'www.openstreetmap.org', 'www.airbnb.de', 'schema.org'].includes(x), `${f}: Fremdhost ${x}`);
  }
});

test('R5-166: FAQPage deckt sich mit dem sichtbaren Text, WebApplication, llms.txt und lastmod', () => {
  const fs = require('node:fs'), path = require('node:path');
  const web = path.join(__dirname, '..', 'web');
  for (const f of ['staedte/barcelona.html', 'en/cities/barcelona.html']) {
    const h = fs.readFileSync(path.join(web, f), 'utf8');
    const graph = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
    const faq = graph.find(n => n['@type'] === 'FAQPage');
    assert.equal(faq.mainEntity.length, 3, f);
    for (const q of faq.mainEntity) assert.ok(h.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(graph.some(n => n['@type'] === 'WebApplication'), f);
  }
  assert.match(fs.readFileSync(path.join(web, 'llms.txt'), 'utf8'), /staymatch\.pro\/staedte\/barcelona\)/);
  assert.match(fs.readFileSync(path.join(web, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/staymatch\.pro\/staedte<\/loc><lastmod>\d{4}-\d\d-\d\d</);
});

test('neue Stadt: ein Lauf ergänzt Seite, Sitemap, Datalist, Kachel, 404-Liste und Datenschutztext (R6-471)', (t) => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'sm-city-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.cpSync(path.join(root, 'web'), path.join(tmp, 'web'), { recursive: true, filter: src => !src.startsWith(path.join(root, 'web', 'data') + path.sep) });
  fs.mkdirSync(path.join(tmp, 'scripts'));
  fs.copyFileSync(gen, path.join(tmp, 'scripts', 'build-city-pages.mjs'));
  fs.copyFileSync(path.join(root, 'PRIVACY.md'), path.join(tmp, 'PRIVACY.md'));
  const d = JSON.parse(fs.readFileSync(path.join(root, 'web', 'data', 'salzburg.json'), 'utf8'));
  fs.writeFileSync(path.join(tmp, 'web', 'data', 'salzburg.json'), JSON.stringify(d));
  fs.writeFileSync(path.join(tmp, 'web', 'data', 'genf.json'), JSON.stringify({ ...d, city: 'Genf' }));
  const list = { genf: { name: { de: 'Genf', en: 'Geneva' }, country: 'CH', aliases: ['genf'] }, salzburg: { name: { de: 'Salzburg', en: 'Salzburg' }, country: 'AT', aliases: ['salzburg'] } };
  fs.writeFileSync(path.join(tmp, 'scripts', 'cities.json'), JSON.stringify(list));
  const script = path.join(tmp, 'scripts', 'build-city-pages.mjs');
  execFileSync(process.execPath, [script], { stdio: 'pipe' });
  execFileSync(process.execPath, [script, '--check'], { stdio: 'pipe' });
  const read = f => fs.readFileSync(path.join(tmp, f), 'utf8');
  assert.ok(fs.existsSync(path.join(tmp, 'web', 'staedte', 'genf.html')) && fs.existsSync(path.join(tmp, 'web', 'en', 'cities', 'geneva.html')));
  assert.match(read('web/sitemap.xml'), /en\/cities\/geneva</);
  assert.match(read('web/index.html'), /<datalist id="cities"><option value="Genf"><option value="Salzburg"><\/datalist>/);
  assert.match(read('web/index.html'), /<a class="city" href="\/staedte\/genf"><span>Genf<\/span><\/a>/);
  assert.match(read('web/en.html'), /<a class="city" href="\/en\/cities\/geneva"><span>Geneva<\/span><\/a>/);
  assert.match(read('web/page404.js'), /genf: \['geneva', 'Geneva'\]/);
  assert.match(read('web/datenschutz.html'), /Für 2 Städte \(Genf, Salzburg\) sind/);
  assert.match(read('web/en/privacy.html'), /<li>2 cities are preloaded/);
  assert.match(read('PRIVACY.md'), /derzeit 2\)/);
});
