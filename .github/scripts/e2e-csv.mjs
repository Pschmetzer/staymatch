// Browser-Test der Web-App für eine nicht vorab geladene Stadt: Ortssuche und Overpass werden aus festen Testdaten beantwortet
// (tests/fixtures/overpass-teststadt.csv, erfunden). Kein Zugriff auf OpenStreetMap-Server.
// Aufruf: node .github/scripts/e2e-csv.mjs (Playwright über NODE_PATH, wie e2e-smoke.mjs)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { FIELDS } = require('../../shared/core.js');
// Spalten der Testdatei nach Namen auf die heutigen Felder abbilden: Overpass liefert genau die abgefragten Spalten,
// und neue Felder dürfen die Testdaten nicht veralten lassen (Zeilen mit falscher Spaltenzahl werden verworfen).
const [head, ...lines] = readFileSync(new URL('../../tests/fixtures/overpass-teststadt.csv', import.meta.url), 'utf8').trim().split('\n').map((l) => l.split('|'));
const col = (f) => head.indexOf(head.includes(f) ? f : '@' + f);
const csv = [FIELDS.map((f) => (f === 'lat' || f === 'lon' ? '@' + f : f)), ...lines.map((v) => FIELDS.map((f) => v[col(f)] ?? ''))].map((r) => r.join('\t')).join('\n') + '\n';
const place = [{ lat: '10.01', lon: '20.01', display_name: 'Teststadt, Testland', name: 'Teststadt', addresstype: 'city', type: 'city', class: 'place', importance: 0.6, boundingbox: ['9.95', '10.07', '19.95', '20.07'] }];
const PORT = 19400 + Math.floor(Math.random() * 500);
const srv = spawn(process.execPath, ['scripts/dev-server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((res, rej) => { srv.stdout.once('data', res); srv.once('exit', rej); });

const problems = [];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});

// overpass: (route) => Antwort auf die Abfrage; liefert die Seite nach dem Klick auf „suchen“
async function search(overpass) {
  const context = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block' }); // Service Worker würde die Umleitungen umgehen
  const page = await context.newPage();
  const asked = [];
  await context.route(/^https:\/\//, (r) => {
    const url = r.request().url();
    if (url.includes('nominatim')) return r.fulfill({ json: place });
    if (url.includes('photon')) return r.fulfill({ json: { features: [] } }); // Vorschläge beim Tippen
    if (url.includes('/api/interpreter')) { asked.push(url); return overpass(r); }
    return r.fulfill({ status: 204, body: '' }); // Kacheln und Sonstiges: nichts aus dem Netz
  });
  page.on('pageerror', (e) => problems.push(`Skriptfehler: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/app`, { waitUntil: 'load' });
  await page.fill('#city', 'Teststadt');
  await page.click('#go');
  return { page, context, asked };
}

try {
  {
    const { page, context, asked } = await search((r) => r.fulfill({ body: csv, contentType: 'text/csv' }));
    try {
      await page.waitForSelector('#results article', { timeout: 20000 });
      const text = await page.locator('#results').innerText();
      for (const name of ['Testhafen', 'Gartenfeld']) if (!text.includes(name)) problems.push(`Viertel fehlt in den Ergebnissen: ${name}`);
    } catch { problems.push('Test-CSV: keine Viertel angezeigt: ' + await page.locator('#status').innerText()); }
    if (!asked.length) problems.push('Test-CSV: Overpass wurde nicht abgefragt');
    await context.close();
  }
  { // Fehlerfall: alle Server überlastet → sichtbare Meldung statt leerer Fläche
    const { page, context } = await search((r) => r.fulfill({ status: 429, body: 'too many requests' }));
    try { await page.getByText(/überlastet/).first().waitFor({ timeout: 90000 }); } catch { problems.push('429: keine Fehlermeldung: ' + await page.locator('#status').innerText()); }
    await context.close();
  }
} finally { await browser.close(); srv.kill(); }
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('Test-CSV ok');
