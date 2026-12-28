// R6-235: Trusted Types auf /app und /en/app (web/tt.js, web/vercel.json)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const { html, scriptUrl } = require(path.join(web, 'tt.js'));

test('CSP verlangt Trusted Types mit genau der default-Policy, tt.js lädt als erstes Skript', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(web, 'vercel.json'), 'utf8'));
  for (const p of ['/app', '/en/app']) {
    const csp = vercel.headers.find(r => r.source === p).headers[0].value;
    assert.match(csp, /require-trusted-types-for 'script'; trusted-types default;/);
  }
  for (const f of ['app.html', 'en/app.html']) assert.match(/<script src="([^"]+)"/.exec(fs.readFileSync(path.join(web, f), 'utf8'))[1], /^\/?tt\.js$/, f);
});

test('Markup der App und von Leaflet bleibt unverändert', () => {
  for (const s of ['<b>Lena</b> a < b <3', '<a class="sub2" href="https://www.openstreetmap.org/?mlat=1&mlon=2#map=18/1/2" target="_blank" rel="noopener">x</a>',
    '<input type="range" id="t-1" data-k="party" min="-10" max="10" step="1" value="3" aria-valuetext="3 von 10: wichtig">', '<option value="0" selected>A &amp; B</option>',
    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="12" height="8" viewBox="0 0 12 8" class="leaflet-attribution-flag"><path fill="#4C7BE1" d="M0 0h12v4H0z"/></svg>',
    '<details open><summary>x</summary><div class="body" hidden>y</div></details>']) assert.equal(html(s), s);
});

test('Gefährliches Markup (vergessenes escapeHtml) wird zu Text', () => {
  for (const s of ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '<b onclick="x()">', '<iframe srcdoc="x"></iframe>', '<a href="javascript:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">', '<a href="//evil.example">', '<svg/onload=alert(1)>', '<div style="x">', '<!--x-->', '<img/src=x/onerror=alert(1)>',
    '<div title="<img src=x onerror=1>" onclick="1">']) {
    const out = html(s);
    for (const tag of out.match(/<[a-zA-Z!][^>]*>?/g) || []) assert.fail(`${s} → ${out} enthält noch ${tag}`);
  }
});

test('Skript-Adressen: nur Service Worker, Rechen-Worker und Leaflet', () => {
  const base = 'https://staymatch.pro/en/app';
  for (const s of ['/sw.js', '/score-worker.js?v=1&core=x', '/vendor/leaflet/leaflet.js']) assert.equal(scriptUrl(s, base), s);
  for (const s of ['https://evil.example/sw.js', '//evil.example/x.js', 'data:text/javascript,1', '/app.js']) assert.equal(scriptUrl(s, base), null, s);
});

// style-src 'self' auf /app: ein per Skript angelegtes <style> wird verworfen, Regeln gehören in app.css
test('App-Skripte legen kein <style> an; Maßstabsleiste und Kompakt-Tabelle sind in app.css geregelt', () => {
  const scripts = [...fs.readFileSync(path.join(web, 'app.html'), 'utf8').matchAll(/<script src="([\w.-]+\.js)"/g)].map(m => m[1]);
  for (const f of scripts) assert.doesNotMatch(fs.readFileSync(path.join(web, f), 'utf8'), /createElement\(\s*['"]style['"]/, f);
  const css = fs.readFileSync(path.join(web, 'app.css'), 'utf8');
  assert.match(css, /#map \.leaflet-control-scale-line \{[^}]*var\(--card\)/);
  // .sr in den Tabellen-Links ist absolut positioniert und verbreitert sonst die ganze Seite
  assert.match(css, /#compactTable \{[^}]*position:relative/);
});
