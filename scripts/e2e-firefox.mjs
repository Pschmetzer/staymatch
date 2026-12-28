// Rauchtest des Firefox-Pakets in einem echten Firefox (kein Airbnb, kein Netz): baut das Add-on, lädt es temporär und
// öffnet selbst gebaute Seiten unter https://www.airbnb.de und https://staymatch.pro über einen lokalen Proxy.
// Aufruf: FIREFOX=/pfad/firefox GECKODRIVER=/pfad/geckodriver node scripts/e2e-firefox.mjs [bilder-ordner]
// Braucht openssl, zip und unzip. Keine npm-Pakete (WebDriver über fetch). Ende 1 bei einem Fehlschlag.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(path.join(tmpdir(), 'sm-ff-'));
const shots = path.resolve(process.argv[2] || path.join(tmp, 'bilder'));
mkdirSync(shots, { recursive: true });
const xpi = path.join(tmp, 'staymatch-firefox.zip');
execFileSync('sh', ['scripts/build-firefox.sh', xpi], { cwd: root, stdio: 'ignore' });
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
  '-keyout', path.join(tmp, 'key.pem'), '-out', path.join(tmp, 'cert.pem')], { stdio: 'ignore' });

const search = readFileSync(path.join(root, 'tests', 'fixtures', 'airbnb', 'de-de-2026-12-25.html'), 'utf8');
const listing = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Wohnung in Gràcia</title></head><body><main>
<script type="application/ld+json">${JSON.stringify({ name: 'Helle Wohnung mit Balkon', aggregateRating: { ratingValue: '4.92', ratingCount: '210' }, geo: { latitude: 41.4, longitude: 2.16 }, address: { addressLocality: 'Barcelona' } })}</script>
<h1>Helle Wohnung mit Balkon</h1><div data-testid="book-it-default"><div>98 € pro Nacht</div></div>
<div data-testid="review-1">Sehr steile Treppen und kein Aufzug. Sauber war es.</div></main></body></html>`;
const bridge = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Brücke</title></head><body><h1>Viertel-Finder (Testseite)</h1></body></html>`;

const origin = https.createServer({ key: readFileSync(path.join(tmp, 'key.pem')), cert: readFileSync(path.join(tmp, 'cert.pem')) }, (req, res) => {
  const host = req.headers.host.split(':')[0];
  const body = host === 'www.airbnb.de' ? (req.url.startsWith('/rooms/') ? listing : req.url.startsWith('/s/') ? search : null)
    : host === 'staymatch.pro' ? bridge : null;
  res.writeHead(body ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
  res.end(body || '');
});
await new Promise(r => origin.listen(0, '127.0.0.1', r));
// Proxy: jede HTTPS-Verbindung landet beim lokalen Server, alles andere wird abgelehnt (nichts geht ins Netz)
const sockets = new Set();
const proxy = http.createServer((req, res) => { res.writeHead(502); res.end(); });
proxy.on('connect', (req, client, head) => {
  const up = net.connect(origin.address().port, '127.0.0.1', () => { client.write('HTTP/1.1 200 OK\r\n\r\n'); up.write(head); up.pipe(client); client.pipe(up); });
  for (const s of [client, up]) { sockets.add(s); s.on('error', () => {}); }
});
await new Promise(r => proxy.listen(0, '127.0.0.1', r));

const WD = 17000 + Math.floor(Math.random() * 1000);
let log = '';
const driver = spawn(process.env.GECKODRIVER || 'geckodriver', ['--port', String(WD), '--allow-system-access'], { stdio: ['ignore', 'pipe', 'pipe'] });
for (const s of [driver.stdout, driver.stderr]) s.on('data', d => { log += d; });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const wd = async (method, url, body) => {
  const r = await fetch(`http://127.0.0.1:${WD}${url}`, { method, body: body && JSON.stringify(body), headers: { 'content-type': 'application/json' } });
  const j = await r.json();
  if (!r.ok) throw new Error(`${method} ${url}: ${j.value?.error}: ${j.value?.message}`);
  return j.value;
};

const UUID = '9b2f7c1a-5d3e-4a68-9f0b-2c7d1e4a8b90';
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` (${detail})` : ''}`); };
let sid;
try {
  for (let i = 0; i < 50; i++) { try { await wd('GET', '/status'); break; } catch { await sleep(200); } }
  const address = `127.0.0.1:${proxy.address().port}`;
  const session = await wd('POST', '/session', { capabilities: { alwaysMatch: {
    acceptInsecureCerts: true, proxy: { proxyType: 'manual', httpProxy: address, sslProxy: address },
    'moz:firefoxOptions': { binary: process.env.FIREFOX || undefined, args: ['-headless'], log: { level: 'info' }, prefs: {
      'intl.accept_languages': 'de-DE, de', 'intl.locale.requested': 'de',
      'extensions.webextensions.uuids': JSON.stringify({ 'staymatch@staymatch.pro': UUID }),
      'devtools.console.stdout.content': true, 'devtools.console.stdout.chrome': true,
    } },
  } } });
  sid = session.sessionId;
  console.log(`Firefox ${session.capabilities.browserVersion}`);
  const s = `/session/${sid}`;
  // Erweiterungsseiten darf WebDriver nicht selbst ansteuern: aus dem Browser-Kontext öffnen (--allow-system-access, nur im Test)
  const go = async url => {
    if (!url.startsWith('moz-extension:')) return wd('POST', `${s}/url`, { url });
    await wd('POST', `${s}/moz/context`, { context: 'chrome' });
    await wd('POST', `${s}/execute/sync`, { script: 'gBrowser.selectedBrowser.loadURI(Services.io.newURI(arguments[0]), { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() })', args: [url] });
    await wd('POST', `${s}/moz/context`, { context: 'content' });
    await sleep(1500);
  };
  const js = (script, ...args) => wd('POST', `${s}/execute/sync`, { script, args });
  const shot = async name => writeFileSync(path.join(shots, `${name}.png`), Buffer.from(await wd('GET', `${s}/screenshot`), 'base64'));
  const until = async (script, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) { const v = await js(script); if (v) return v; } return null; };
  await wd('POST', `${s}/window/rect`, { width: 1280, height: 900 });
  const addon = await wd('POST', `${s}/moz/addon/install`, { path: xpi, temporary: true });
  check('Add-on lässt sich temporär laden', addon === 'staymatch@staymatch.pro', addon);
  await sleep(1500);

  await go('https://www.airbnb.de/s/Barcelona/homes?adults=2&checkin=2027-05-07&checkout=2027-05-10');
  const panel = await until(`return document.querySelectorAll('html > div, body > div').length`);
  await sleep(2000);
  // Panel und Plaketten liegen in geschlossenen Shadow Roots: geprüft wird, dass sie da sind (und im Bild)
  const hosts = await js(`return [...document.querySelectorAll('*')].filter(e => /staymatch|^sm-/i.test(e.id + ' ' + e.className + ' ' + e.tagName) || [...e.attributes].some(a => a.name.startsWith('data-staymatch') || a.name.startsWith('data-sm'))).map(e => e.tagName + '#' + e.id + '.' + e.className).slice(0, 12)`);
  check('Suchseite: Content-Skripte fügen Panel und Plaketten ein', !!panel && hosts.length > 0, hosts.join(' '));
  await shot('firefox-suche');

  await go(`moz-extension://${UUID}/popup.html`);
  const status = await until(`return document.querySelectorAll('#list .item:not(.muted)').length || null`);
  const text = await js(`return (document.getElementById('pageStatus').textContent + ' | ' + document.getElementById('list').textContent).replace(/\\s+/g, ' ').slice(0, 200)`);
  check('Popup: die bewerteten Unterkünfte der Suche stehen darin', !!status, text);
  const side = await js(`return document.getElementById('sideOpen').hidden`);
  check('Popup: kein Seitenleisten-Knopf (Firefox hat keine sidePanel-API)', side === true);
  await shot('firefox-popup');

  await go('https://www.airbnb.de/rooms/101?adults=2');
  await sleep(2500);
  await shot('firefox-unterkunft');
  await go(`moz-extension://${UUID}/popup.html`);
  await sleep(500);
  await js(`document.getElementById('tab-all').click()`);
  const seen = await until(`return /Helle Wohnung|Gràcia/.test(document.getElementById('list').textContent) || null`);
  check('Verlauf: die geöffnete Unterkunft ist gespeichert', !!seen, await js(`return document.getElementById('list').textContent.replace(/\\s+/g, ' ').slice(0, 160)`));

  await go(`moz-extension://${UUID}/options.html`);
  const opts = await until(`return document.querySelectorAll('input, select').length || null`);
  check('Optionsseite lädt', opts > 3, `${opts} Felder`);
  await shot('firefox-optionen');

  await go('https://staymatch.pro/app');
  await sleep(1000);
  await js(`localStorage.setItem('sm_trip', JSON.stringify({ city: 'Barcelona', budget: 111, nights: 3, people: [{ name: 'A' }, { name: 'B' }], areas: [{ name: 'Gràcia', match: 90, lat: 41.4, lon: 2.16 }], savedAt: Date.now() }))`);
  await go('https://staymatch.pro/app');
  await sleep(2000);
  await go(`moz-extension://${UUID}/popup.html`);
  const trip = await until(`return /Barcelona/.test(document.getElementById('trip').textContent) || null`, 5000);
  check('Brücke: die Reise aus dem Viertel-Finder kommt im Plugin an', !!trip, await js(`return document.getElementById('trip').textContent.slice(0, 120)`));

  const errors = log.split('\n').filter(l => /JavaScript (error|warning).*moz-extension|console\.error/i.test(l) && /moz-extension/.test(l));
  check('Keine Fehler aus der Erweiterung in der Konsole', errors.length === 0, errors.slice(0, 5).join(' | ').slice(0, 600));
} finally {
  if (sid) await wd('DELETE', `/session/${sid}`).catch(() => {});
  driver.kill();
  for (const x of sockets) x.destroy();
  proxy.close(); origin.close(); origin.closeAllConnections();
  if (!process.argv[2]) console.log(`Bilder: ${shots}`); else rmSync(tmp, { recursive: true, force: true });
}
process.exit(results.length && results.every(Boolean) ? 0 : 1);
