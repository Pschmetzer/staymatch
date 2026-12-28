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

test('Stadtseite: Titel, canonical, ODbL-Hinweis, keine Fremdhosts außer OSM-Lizenzlinks', async () => {
  const { rankCity } = await import('../scripts/build-city-pages.mjs');
  const dir = path.join(root, 'web', 'staedte'), dataDir = path.join(root, 'web', 'data');
  const pages = fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort();
  // Sollbestand aus den Datendateien: eine verlorene oder verwaiste Stadtseite fällt auf (R6-488)
  const data = fs.readdirSync(dataDir).filter(f => f.endsWith('.json') && f !== 'index.json').sort();
  assert.deepEqual(pages, data.map(f => f.replace('.json', '.html')), 'je web/data/*.json genau eine Stadtseite');
  assert.equal(fs.readdirSync(path.join(root, 'web', 'en', 'cities')).filter(f => f.endsWith('.html')).length, data.length, 'je Stadt eine englische Seite');
  for (const f of pages) {
    const h = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.match(h, /<title>Wo übernachten in .+\? Beste Viertel.+<\/title>/);
    assert.ok(h.includes(`rel="canonical" href="https://staymatch.pro/staedte/${f.replace('.html', '')}"`), f);
    assert.ok(h.includes('OpenStreetMap') && h.includes('ODbL'), f + ' ohne Quellenangabe');
    const n = (h.match(/<li><b>/g) || []).length; // kleine Städte (Salzburg) haben zu wenig Viertel mit Mindestabstand für volle 5
    const top = Object.values(rankCity(JSON.parse(fs.readFileSync(path.join(dataDir, f.replace('.html', '.json')), 'utf8'))).top);
    assert.ok(top.every(list => list.length >= 3 && list.length <= 5), f + ': je Reisetyp 3 bis 5 Viertel');
    assert.equal(n, top.reduce((sum, list) => sum + list.length, 0), f + ': Listeneinträge wie in rankCity');
    assert.ok(![...h.matchAll(/<script[^>]*>/gi)].some(m => !m[0].includes('application/ld+json') && !m[0].includes('src="/theme-legal.js"')), f + ' nur JSON-LD und das eigene Theme-Skript');
    const hosts = new Set([...h.matchAll(/https?:\/\/([^/"' ]+)/g)].map(m => m[1]));
    // github.com nur als Link zur Vorlage der Stadt-Patenschaft (R7-733)
    for (const m of h.matchAll(/https:\/\/github\.com[^"]*/g)) assert.equal(m[0], 'https://github.com/Pschmetzer/staymatch/issues/new?template=stadt-pate.yml', f);
    for (const x of hosts) assert.ok(['staymatch.pro', 'opendatacommons.org', 'www.openstreetmap.org', 'www.airbnb.de', 'schema.org', 'github.com'].includes(x), `${f}: Fremdhost ${x}`);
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

test('R6-490: Stadtseiten-Titel höchstens 60, Beschreibung höchstens 160 Zeichen, alle verschieden', () => {
  const web = path.join(root, 'web');
  const text = s => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const pages = ['staedte', 'en/cities'].flatMap(d => fs.readdirSync(path.join(web, d)).filter(f => f.endsWith('.html')).map(f => `${d}/${f}`));
  const seen = { Titel: new Set(), Beschreibung: new Set() };
  for (const f of pages) {
    const h = fs.readFileSync(path.join(web, f), 'utf8');
    for (const [what, re, max] of [['Titel', /<title>([^<]*)<\/title>/, 60], ['Beschreibung', /<meta name="description" content="([^"]*)"/, 160]]) {
      const v = text(re.exec(h)[1]);
      assert.ok(v.length > 0 && v.length <= max, `${f}: ${what} hat ${v.length} Zeichen (höchstens ${max}): ${v}`);
      assert.ok(!seen[what].has(v), `${f}: ${what} doppelt: ${v}`);
      seen[what].add(v);
    }
  }
});

test('Stadtseiten und Übersicht: kein Inline-<style>, Regeln stehen in legal.css (R6-432)', () => {
  const fs = require('node:fs'), path = require('node:path');
  const web = path.join(__dirname, '..', 'web');
  const pages = ['staedte', 'en/cities'].flatMap((d) => fs.readdirSync(path.join(web, d)).map((f) => `${d}/${f}`)).concat('staedte.html', 'en/cities.html');
  for (const f of pages) assert.doesNotMatch(fs.readFileSync(path.join(web, f), 'utf8'), /<style|\sstyle=/, f);
  assert.match(fs.readFileSync(path.join(web, 'legal.css'), 'utf8'), /\.stadt \.bars\{/);
});

test('Stadt-Patenschaft: Einladung ohne Eintrag, Name (maskiert) mit Eintrag, nur bekannte Städte (R7-733)', async () => {
  const { renderPage, renderPageEn } = await import(require('node:url').pathToFileURL(gen));
  const d = JSON.parse(fs.readFileSync(path.join(root, 'web', 'data', 'lissabon.json'), 'utf8'));
  const pate = (h) => /<p id="pate">.*?<\/p>/.exec(h)[0];
  assert.match(pate(renderPage('lissabon.json', d, { patrons: {} })), /Stadt-Patenschaft übernehmen/);
  assert.match(pate(renderPageEn('lissabon.json', d, { patrons: {} })), /city patron/);
  const patrons = { lissabon: { name: 'A <B>', since: '2027-01' } };
  assert.match(pate(renderPage('lissabon.json', d, { patrons })), /<b>A &lt;B&gt;<\/b> \(Patenschaft seit 01\.2027\)/);
  assert.match(pate(renderPageEn('lissabon.json', d, { patrons })), /<b>A &lt;B&gt;<\/b>.*since 2027-01/);
  for (const [key, p] of Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'city-patrons.json'), 'utf8')))) {
    assert.ok(fs.existsSync(path.join(root, 'web', 'data', key + '.json')), key);
    assert.ok(p.name && /^\d{4}-\d{2}$/.test(p.since), key);
  }
});
