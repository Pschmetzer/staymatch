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
    const n = (h.replace(/<section id="gruppen">[\s\S]*?<\/section>/, '').match(/<li><b>/g) || []).length; // kleine Städte (Salzburg) haben zu wenig Viertel mit Mindestabstand für volle 5
    assert.ok(n >= 20 && n <= 25, f + `: 5 Typen × bis zu 5 Viertel, gefunden ${n}`);
    assert.ok(![...h.matchAll(/<script[^>]*>/gi)].some(m => !m[0].includes('application/ld+json') && !m[0].includes('src="/theme-legal.js"') && !m[0].includes('src="/stadt-share.js"')), f + ' nur JSON-LD, Theme- und Teilen-Skript');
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

test('Stadtseiten und Übersicht: kein Inline-<style>, Regeln stehen in legal.css (R6-432)', () => {
  const fs = require('node:fs'), path = require('node:path');
  const web = path.join(__dirname, '..', 'web');
  const pages = ['staedte', 'en/cities'].flatMap((d) => fs.readdirSync(path.join(web, d)).map((f) => `${d}/${f}`)).concat('staedte.html', 'en/cities.html');
  for (const f of pages) assert.doesNotMatch(fs.readFileSync(path.join(web, f), 'utf8'), /<style|\sstyle=/, f);
  assert.match(fs.readFileSync(path.join(web, 'legal.css'), 'utf8'), /\.stadt \.bars\{/);
});

test('I-335: Gruppen-Rangliste auf Deutsch und Englisch, absteigend und deckungsgleich mit dem JSON-LD', () => {
  for (const [f, title] of [['staedte/barcelona.html', 'Beste Viertel in Barcelona für Gruppen'], ['en/cities/barcelona.html', 'Best neighborhoods in Barcelona for groups']]) {
    const h = fs.readFileSync(path.join(root, 'web', f), 'utf8');
    const sec = h.match(/<section id="gruppen">([\s\S]*?)<\/section>/)[1];
    assert.ok(sec.includes(`<h2>${title}</h2>`) && h.includes('href="#gruppen"'), f);
    const rows = [...sec.matchAll(/<li><b>(.*?)<\/b> <span class="pts">(\d+) /g)];
    assert.ok(rows.length >= 3 && rows.every((r, i) => !i || +rows[i - 1][2] >= +r[2]), f);
    const ld = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(n => n.name === title);
    assert.equal(ld.itemListElement.length, rows.length, f);
  }
});
