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

test('R6-366: Antwortsatz steht direkt unter der Überschrift, Gleichstand nennt alle', async () => {
  const B = await import('../scripts/build-city-pages.mjs');
  const r = list => ({ top: { party: list.map(([n, s]) => ({ a: { name: n }, s })) } });
  assert.equal(B.answerText('Berlin', r([['X', 91], ['Y', 80]]), 'de'), 'Für Party ist X in Berlin am besten bewertet, 91 von 100.');
  assert.equal(B.answerText('Berlin', r([['X', 95], ['Y', 95]]), 'de'), 'Für Party sind X und Y in Berlin am besten bewertet, je 95 von 100.');
  assert.equal(B.answerText('Berlin', r([]), 'de'), '');
  for (const f of ['../web/staedte/berlin.html', '../web/en/cities/berlin.html'])
    assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname, f), 'utf8'), /<\/h1>\n<p class="antwort">[^<]+100[^<]*<\/p>/);
});

test('R6-370: Stadtseiten mit Stadtbild zeigen es mit Alt-Text, andere ohne kaputtes Bild', () => {
  const fs = require('node:fs'), path = require('node:path'), web = path.join(__dirname, '..', 'web');
  const read = f => fs.readFileSync(path.join(web, f), 'utf8');
  assert.match(read('staedte/berlin.html'), /<img class="hero" src="\/media\/staedte\/berlin\.webp"[^>]+alt="Stimmungsbild Berlin"/);
  assert.match(read('en/cities/rome.html'), /<img class="hero" src="\/media\/staedte\/rom\.webp"[^>]+alt="Illustrative view of Rome"/);
  assert.doesNotMatch(read('staedte/zurich.html'), /<img/);
});

test('R6-371: deutsche Seiten nennen den Datenstand ausgeschrieben mit <time datetime>', () => {
  const fs = require('node:fs'), path = require('node:path'), web = path.join(__dirname, '..', 'web');
  for (const f of ['staedte/berlin.html', 'staedte.html']) {
    const html = fs.readFileSync(path.join(web, f), 'utf8');
    assert.match(html, /Stand(?: der Daten:)? <time datetime="\d{4}-\d{2}-\d{2}">\d{1,2}\. [A-ZÄa-zä]+ \d{4}<\/time>/, f);
    const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, ' ');
    assert.doesNotMatch(text, /\d{4}-\d{2}-\d{2}|\d{2}\.\d{2}\.\d{4}/, f);
  }
});
