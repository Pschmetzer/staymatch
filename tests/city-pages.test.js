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
    const n = (h.replace(/<section id="gruppen">[\s\S]*?<\/section>/, '').match(/<li><b>/g) || []).length; // kleine Städte (Salzburg) haben zu wenig Viertel mit Mindestabstand für volle 5
    const top = Object.values(rankCity(JSON.parse(fs.readFileSync(path.join(dataDir, f.replace('.html', '.json')), 'utf8'))).top);
    assert.ok(top.every(list => list.length >= 3 && list.length <= 5), f + ': je Reisetyp 3 bis 5 Viertel');
    assert.equal(n, top.reduce((sum, list) => sum + list.length, 0), f + ': Listeneinträge wie in rankCity');
    assert.ok(![...h.matchAll(/<script[^>]*>/gi)].some(m => !m[0].includes('application/ld+json') && !m[0].includes('src="/theme-legal.js"') && !m[0].includes('src="/stadt-share.js"')), f + ' nur JSON-LD, Theme- und Teilen-Skript');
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

test('neue Stadt: ein Lauf ergänzt Seite, Sitemap, Datalist, Kachel, 404-Liste und Datenschutztext (R6-471)', (t) => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'sm-city-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.cpSync(path.join(root, 'web'), path.join(tmp, 'web'), { recursive: true, filter: src => !src.startsWith(path.join(root, 'web', 'data') + path.sep) });
  fs.mkdirSync(path.join(tmp, 'scripts'));
  fs.cpSync(path.dirname(gen), path.join(tmp, 'scripts'), { recursive: true }); // der Generator importiert weitere Skripte
  fs.cpSync(path.join(root, 'extension'), path.join(tmp, 'extension'), { recursive: true });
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
