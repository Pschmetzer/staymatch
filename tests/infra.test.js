// Infrastruktur: vercel.json (Weiterleitungen, Cache, CSP je Route), 404-Alias-Tabelle, dev-server-Header, Altadresse staymatch-tau
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const web = path.join(root, 'web');
const vercel = JSON.parse(fs.readFileSync(path.join(web, 'vercel.json'), 'utf8'));
const exists = (p) => [p, p + '.html', path.join(p, 'index.html')].some((f) => fs.existsSync(f) && fs.statSync(f).isFile());

test('www.staymatch.pro leitet jeden Pfad per 308 auf die Hauptadresse (R7-265)', () => {
  // Zuerst in der Liste, sonst greift auf www vorher eine Pfad-Weiterleitung (zwei Sprünge)
  assert.deepEqual(vercel.redirects[0], { source: '/:path*', has: [{ type: 'host', value: 'www.staymatch.pro' }], destination: 'https://staymatch.pro/:path*', permanent: true });
});

test('Weiterleitungen: Quellen sind eindeutig, Ziele existieren (Seite oder Stadtseite), keine Ketten', () => {
  const sources = vercel.redirects.map((r) => r.source);
  assert.equal(new Set(sources).size, sources.length, 'doppelte Quelle');
  for (const r of vercel.redirects.filter((x) => !x.has)) { // Host-Weiterleitungen haben ihren eigenen Test
    const dest = r.destination.split('#')[0].replace(/^\//, '');
    assert.ok(dest === '' || exists(path.join(web, dest)), `${r.source} → ${r.destination}: Ziel fehlt`);
    assert.ok(!sources.includes('/' + dest) || dest === '', `${r.source} → ${r.destination} ist eine Kette`);
    assert.ok(!exists(path.join(web, r.source.replace(/^\//, ''))) || r.source === '/favicon.ico', `${r.source} existiert als Datei und wird überdeckt`);
  }
});

test('Alte Vercel-Adresse bekommt noindex, staymatch.pro nicht (R7-264)', () => {
  // Die Regel für /data/ und das ZIP (R6-380) ist eine zweite, ohne Host; hier zählt jede, die alle Seiten trifft
  const robots = vercel.headers.filter((r) => r.headers.some((h) => h.key === 'X-Robots-Tag') && new RegExp(`^${r.source}$`).test('/'));
  assert.equal(robots.length, 1);
  assert.deepEqual(robots[0].has, [{ type: 'host', value: '.*\\.vercel\\.app' }], 'nie ohne Host-Bedingung, sonst fällt die ganze Seite aus Google');
  assert.equal(robots[0].source, '/(.*)');
  assert.deepEqual(robots[0].headers, [{ key: 'X-Robots-Tag', value: 'noindex' }]);
});

test('404-Alias-Tabelle und Städteliste passen zu scripts/cities.json', () => {
  const html = require('./helpers/web.js').inlineScripts(fs.readFileSync(path.join(web, '404.html'), 'utf8'));
  const cities = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'cities.json'), 'utf8'));
  const cityObj = /const cities = (\{[^}]+\})/.exec(html)[1];
  const slugs = [...cityObj.matchAll(/(\w+): '/g)].map((m) => m[1]).sort();
  const fetched = Object.keys(cities).filter((k) => fs.existsSync(path.join(web, 'data', `${k}.json`))).sort(); // vorgemerkte Städte ohne Datei haben noch keine Stadtseite
  assert.deepEqual(slugs, fetched, 'Städte in 404.html ≠ cities.json (mit Datei)');
  const alias = Object.fromEntries([...(/const alias = \{([^}]+)\}/.exec(html)[1]).matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]));
  for (const [a, slug] of Object.entries(alias)) assert.ok((cities[slug]?.aliases || []).includes(a), `Alias ${a} → ${slug} fehlt in cities.json`);
  for (const r of vercel.redirects.filter((x) => x.source.startsWith('/staedte/'))) {
    assert.ok(alias[r.source.split('/').pop()], `Weiterleitung ${r.source} fehlt in der 404-Alias-Tabelle`);
  }
});

test('Cache-Control: immutable nur für JS/CSS, die im Build-Ausgang mit ?v=Hash verlinkt sind; Daten und Medien gecacht, Index und Seiten frisch', () => {
  const cache = vercel.headers.filter((r) => r.headers.some((h) => h.key === 'Cache-Control'));
  const val = (src) => cache.find((r) => r.source.includes(src)).headers.find((h) => h.key === 'Cache-Control').value;
  for (const r of cache) {
    const v = r.headers.find((h) => h.key === 'Cache-Control').value;
    if (/immutable/.test(v) && !r.source.startsWith('/fonts/')) assert.match(r.source, /^\/\((?:app\|app-extra\|core\|scoring|theme-home\|home-page|app\|site\|legal)\)\\\.(js|css)$/, `${r.source}: immutable nur für gehashte Dateien`);
  }
  assert.match(cache.find((r) => r.source === '/data/index\\.json').headers[0].value, /must-revalidate/);
  assert.ok(!new RegExp('^' + cache.find((r) => r.source.startsWith('/data/(')).source + '$').test('/data/index.json'), 'Datenregel darf index.json nicht abdecken');
  for (const s of ['/vendor/', '/media/', '/data/', 'og(-en)?']) assert.match(val(s), /max-age=\d{5,}/, s);
  assert.match(val('(app|app-extra'), /max-age=31536000, immutable/); // Build hängt ?v=Hash an
  // Schriften: kein ?v=, dafür steht die Version im Dateinamen (neue Schriftfassung = neuer Name)
  assert.match(val('/fonts/'), /max-age=31536000, immutable/);
  for (const f of fs.readdirSync(path.join(web, 'fonts')).filter((n) => n.endsWith('.woff2'))) assert.match(f, /-\d+\.\d+-/, `${f}: Version im Namen fehlt`);
  assert.match(val('(theme-home|home-page)'), /max-age=31536000, immutable/); // Skripte der Startseiten (R6-426)
});

test('Alle Pfade außer /app: CSP ohne Fremddienste; Regeln überschneiden sich nicht', () => {
  const rules = vercel.headers.filter((r) => r.headers.some((h) => h.key === 'Content-Security-Policy'));
  const hit = (p) => rules.filter((r) => new RegExp(`^${r.source}$`).test(p));
  for (const p of ['/app', '/', '/en', '/staedte/rom', '/404', '/datenschutz', '/data/rom.json']) assert.equal(hit(p).length, 1, p);
  for (const p of ['/', '/en', '/staedte/rom', '/datenschutz']) {
    const csp = hit(p)[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
    assert.match(csp, /connect-src 'self';/);
  }
});

test('dev-server liefert die CSP je Route wie vercel.json', async (t) => {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, PORT: String(port) };
  delete env.HOST;
  const srv = spawn(process.execPath, [path.join(root, 'scripts', 'dev-server.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => srv.kill());
  await new Promise((res, rej) => { srv.stdout.once('data', res); srv.once('exit', rej); });
  const csp = (p) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: p }, (r) => { r.resume(); res(r.headers['content-security-policy']); }).on('error', rej));
  assert.match(await csp('/app'), /nominatim/);
  assert.doesNotMatch(await csp('/'), /nominatim|overpass/);
  assert.doesNotMatch(await csp('/staedte/rom'), /nominatim|overpass/);
});

test('Altadresse staymatch-tau.vercel.app: Anzahl in web/ und Skripten (Warnung, bis der Kern umgestellt ist)', (t) => {
  const hits = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return ['vendor', 'data', 'media', 'node_modules'].includes(e.name) ? null : walk(p);
    if (!/\.(html|js|mjs|json|sh|xml|txt)$/.test(e.name)) return null;
    let text = fs.readFileSync(p, 'utf8');
    // vercel.json darf die alte Adresse nur als Host-Bedingung nennen (noindex, R7-264)
    if (p === path.join(web, 'vercel.json')) text = text.replaceAll('{"type": "host", "value": "staymatch-tau.vercel.app"}', '');
    if (text.includes('staymatch-tau')) hits.push(path.relative(root, p));
  });
  walk(web); walk(path.join(root, 'scripts'));
  const wl = hits.filter((f) => !/core\.js$/.test(f)); // core.js (Kern/manifest) wird von einer anderen Session umgestellt
  if (hits.length) t.diagnostic(`Warnung: staymatch-tau noch in ${hits.join(', ')}`);
  if (process.env.STRICT_OLD_HOST) assert.deepEqual(hits, []);
  assert.deepEqual(wl, [], 'staymatch-tau nur noch im Kern (core.js) erlaubt, bis dort umgestellt ist');
});

test("CSP: style-src ohne 'unsafe-inline' (R8-E1); keine Seite hat <style> oder style=-Attribute", () => {
  for (const r of vercel.headers) for (const h of r.headers) {
    if (h.key === 'Content-Security-Policy') assert.equal(/style-src ([^;]+)/.exec(h.value)[1], "'self'", r.source);
  }
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
  for (const f of walk(web).filter((p) => p.endsWith('.html'))) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /<style\b|<[a-z][^>]*\sstyle=/i, path.relative(web, f));
});

test("CSP: script-src ohne 'unsafe-inline'; keine Seite hat Inline-Skript oder Inline-Ereignisattribute", () => {
  for (const r of vercel.headers) for (const h of r.headers) {
    if (h.key !== 'Content-Security-Policy') continue;
    const script = /script-src ([^;]+)/.exec(h.value)[1];
    assert.equal(script, "'self'", `${r.source}: script-src muss 'self' sein`);
  }
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
  for (const f of walk(web).filter((p) => p.endsWith('.html'))) {
    const html = fs.readFileSync(f, 'utf8');
    for (const m of html.matchAll(/<script\b([^>]*)>/g)) assert.ok(/\bsrc=|type="application\/(ld\+)?json"/.test(m[1]), `${path.relative(web, f)}: Inline-Skript verletzt die CSP, in eine Datei auslagern`);
    assert.ok(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(html), `${path.relative(web, f)}: Inline-Ereignisattribut verletzt die CSP`);
    assert.ok(!/href="javascript:/i.test(html), `${path.relative(web, f)}: javascript:-Adresse`);
  }
});

test('Vercel-Adressen: nur dort X-Robots-Tag noindex, keine Umleitung (Bridge und gespeicherte Daten bleiben)', () => {
  const rules = vercel.headers.filter((r) => r.headers.some((h) => h.key === 'X-Robots-Tag') && new RegExp(`^${r.source}$`).test('/'));
  assert.equal(rules.length, 1);
  const host = new RegExp(`^${rules[0].has[0].value}$`);
  assert.equal(rules[0].has[0].type, 'host');
  assert.ok(host.test(['staymatch', 'tau.vercel.app'].join('-')));
  assert.ok(!host.test('staymatch.pro'));
  assert.ok(!(vercel.redirects || []).some((r) => JSON.stringify(r).includes('vercel.app')));
});
