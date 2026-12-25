// PWA: Manifest, Service Worker (nur gleiche Herkunft), CSP nur für /app, Registrierung in app.html
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const { inlineScripts } = require('./helpers/web.js');
const read = (f) => inlineScripts(fs.readFileSync(path.join(web, f), 'utf8'));
const vercel = JSON.parse(read('vercel.json'));
const csp = (src) => vercel.headers.find((r) => r.source === src).headers[0].value;

test('Manifest: Start und Geltungsbereich /app, Symbole vorhanden, in app.html verlinkt', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, '/app'); assert.equal(m.scope, '/app'); assert.equal(m.display, 'standalone');
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(web, i.src)), i.src);
  assert.ok(read('app.html').includes('<link rel="manifest" href="manifest.webmanifest">'));
});

test('CSP: worker-src und manifest-src nur auf /app und /en/app, sonst weiter zu', () => {
  assert.match(csp('/app'), /worker-src 'self'; manifest-src 'self'/);
  assert.match(csp('/((?!(?:(?:en/)?app|widget)$).*)'), /worker-src 'none'/);
  assert.ok(!csp('/((?!(?:(?:en/)?app|widget)$).*)').includes('manifest-src'));
});

test('Service Worker: fasst nur gleiche Herkunft und GET an, nie Fremddienste', () => {
  const sw = read('sw.js');
  assert.ok(sw.includes("url.origin !== self.location.origin") && sw.includes("req.method !== 'GET'"));
  assert.ok(!/nominatim|overpass|openstreetmap|airbnb/i.test(sw), 'keine Fremddienste im Worker');
  assert.ok(sw.includes("/*BUILD*/'dev'") && sw.includes('/*SHELL*/[]'), 'Platzhalter für den Build');
  const h = (s) => vercel.headers.find((r) => r.source.includes(s)).headers[0].value;
  assert.match(h('sw\\.js'), /must-revalidate/);
});

test('app.html: Service Worker nur für /app und /en/app registriert, Leaflet nicht mehr fest eingebunden', () => {
  const html = read('app.html');
  assert.ok(html.includes("register('/sw.js', { scope: /^\\/en\\//.test(location.pathname) ? '/en/app' : '/app' })") && html.includes("'serviceWorker' in navigator"));
  assert.ok(!/<script src="vendor\/leaflet/.test(html) && !/<link rel="stylesheet" href="vendor\/leaflet/.test(html));
  const app = read('app.js');
  assert.ok(app.includes('vendor/leaflet/leaflet.js') && app.includes('vendor/leaflet/leaflet.css'));
  assert.ok(!html.includes('vendor/leaflet/'), 'kein Vorladen beim Start: erst beim ersten Kartenbedarf (R6-233)');
});

test("CSP /app: style-src 'self', darum keine style=-Attribute und kein <style> in Seite und erzeugtem HTML (R6-234)", () => {
  for (const p of ['/app', '/en/app']) assert.match(csp(p), /style-src 'self';/);
  for (const f of ['app.html', 'en/app.html']) assert.ok(!/<style\b|<[a-z][^>]*\sstyle=/i.test(read(f)), f);
  for (const f of ['app.js', 'app-extra.js', 'gruppe.js', 'scoring.js', 'app-ui.js', 'app-boot.js']) assert.ok(!/style=["$\\]|setAttribute\('style'|cssText/.test(read(f)), f);
});
