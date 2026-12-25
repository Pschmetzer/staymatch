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

test('App-Skripte setzen kein style-Attribut im Markup (die Policy macht daraus Text, app-more.js bricht beim Start ab)', () => {
  for (const f of ['app.js', 'app-extra.js', 'app-more.js', 'app-ui.js', 'gruppe.js', 'insights.js', 'scoring.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(web, f), 'utf8'), /<[a-z][^<>`]*\sstyle=/i, f);
  }
});
