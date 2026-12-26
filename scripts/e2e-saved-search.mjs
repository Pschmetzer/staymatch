// IDEEN Nr. 396: Playwright-Test gegen eine gespeicherte Kopie der Airbnb-Suchseite. Nur lokal: die Kopie gehört nicht ins Repo
// (tests/saved/ steht in .gitignore), in CI läuft das nicht.
// Aufruf: node scripts/e2e-saved-search.mjs [datei.html | ordner]   (Standard: tests/saved/)
// Speichern: Suchseite im Browser öffnen, ganz hinunterscrollen, „Seite speichern unter“ → „nur HTML“.
// Playwright ist keine Abhängigkeit: global installiert oder über NODE_PATH (npm install -g playwright).
// Die Seite läuft ohne ihre eigenen Skripte und ohne Netz; die Plugin-Skripte aus dem Manifest werden eingespielt.
// Ausgegeben werden nur Zahlen, nie Seiteninhalt. Ende 1, wenn Preis, Sterne oder Betten nirgends erkannt werden.
import { readFile, readdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv[2] || path.join(root, 'tests', 'saved');
let files = [];
try {
  files = (await stat(arg)).isDirectory() ? (await readdir(arg)).filter(f => /\.html?$/i.test(f)).sort().map(f => path.join(arg, f)) : [arg];
} catch {}
if (!files.length) { console.error(`Keine gespeicherte Suchseite gefunden (${arg}). Lege eine .html-Datei nach tests/saved/ oder gib sie als Argument an.`); process.exit(2); }
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.error('Playwright fehlt: npm install -g playwright, dann NODE_PATH="$(npm root -g)" setzen.'); process.exit(2); }

const manifest = JSON.parse(await readFile(path.join(root, 'extension', 'manifest.json'), 'utf8'));
const scripts = manifest.content_scripts.find(c => (c.js || []).includes('content-common.js')).js;
const sources = await Promise.all(scripts.map(f => readFile(path.join(root, 'extension', f), 'utf8')));
const URL_ = 'https://www.airbnb.de/s/x/homes';

// Ersatz für die Erweiterungs-Schnittstelle: Speicher nur im Arbeitsspeicher
const mock = version => {
  const data = {}, listeners = [];
  const pick = k => k == null ? { ...data } : Object.fromEntries([].concat(typeof k === 'object' && !Array.isArray(k) ? Object.keys(k) : k).filter(x => x in data).map(x => [x, data[x]]));
  window.chrome = {
    storage: {
      local: {
        get: async k => JSON.parse(JSON.stringify(pick(k))),
        set: async o => { const ch = {}; for (const [k, v] of Object.entries(o)) { ch[k] = { oldValue: data[k], newValue: v }; data[k] = JSON.parse(JSON.stringify(v)); } listeners.forEach(f => f(ch)); },
        remove: async k => { for (const x of [].concat(k)) delete data[x]; },
      },
      onChanged: { addListener: f => listeners.push(f) },
    },
    runtime: { id: 'staymatch-e2e', getManifest: () => ({ version }), sendMessage: async () => {} },
    i18n: { getUILanguage: () => 'de' },
  };
  window.__STAYMATCH_TEST__ = { diagDelay: 30, debounce: 5 };
};

const browser = await chromium.launch();
let failed = 0;
try {
  for (const file of files) {
    const html = await readFile(file, 'utf8');
    const context = await browser.newContext({ locale: 'de-DE' });
    // alles außer der gespeicherten Seite wird abgebrochen: nichts geht ins Netz
    await context.route('**/*', r => r.request().url() === URL_
      ? r.fulfill({ body: html, contentType: 'text/html; charset=utf-8', headers: { 'content-security-policy': "script-src 'none'" } })
      : r.abort());
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(URL_, { waitUntil: 'domcontentloaded' });
    await page.evaluate(mock, manifest.version);
    for (const s of sources) await page.evaluate(s);
    const panel = await page.waitForFunction(() => window.__STAYMATCH_TEST__.shadow?.('sm-search')?.querySelector('.item'), null, { timeout: 8000 }).then(() => true, () => false);
    const r = await page.evaluate(() => {
      const P = window.StayMatchParse, list = P.parseSearch(document);
      const n = f => list.filter(f).length;
      return { listings: list.length, price: n(l => l.totalPrice != null), stars: n(l => l.rating != null || l.isNew), beds: n(l => l.beds != null || l.bedrooms != null), badges: document.querySelectorAll('[data-staymatch-badge]').length };
    });
    const checks = [['Unterkünfte gelesen', r.listings > 0], ['Preise', r.price > 0], ['Sterne', r.stars > 0], ['Betten', r.beds > 0], ['Panel mit Treffern', panel], ['Punkte an den Karten', r.badges > 0], ['keine Skriptfehler', !errors.length]];
    console.log(`${path.basename(file)}: ${JSON.stringify(r)}`);
    for (const [name, ok] of checks) console.log(`  ${ok ? '✓' : '✗'} ${name}`);
    for (const e of errors) console.log(`  Fehler: ${e}`);
    if (checks.some(([, ok]) => !ok)) failed++;
    await context.close();
  }
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
