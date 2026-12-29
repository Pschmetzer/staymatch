// Bilder für den Chrome Web Store (STORE.md): echtes Plugin auf einer selbst gebauten Beispielseite, kein Airbnb, kein Netz.
// Aufruf: npm run check:store && NODE_PATH="$(npm root -g)" node scripts/store/shots.mjs   (Playwright mit Chromium; braucht unzip)
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = path.join(root, 'docs', 'store');
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright');
const tmp = mkdtempSync(path.join(tmpdir(), 'sm-store-'));
execFileSync('unzip', ['-q', path.join(root, 'web', 'staymatch-plugin.zip'), '-d', path.join(tmp, 'ext')]);
const font = readFileSync(path.join(root, 'web', 'fonts', 'inter-4.001-latin.woff2')).toString('base64');
const icon = readFileSync(path.join(root, 'extension', 'icons', '128.png')).toString('base64');
const base = `@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,sans-serif;color:#1d1d1f;background:#fbfaf8}`;
const badge = '<span style="display:inline-block;background:#1d1d1f;color:#fff;border-radius:999px;padding:4px 12px;font:600 13px Inter">Beispiel</span>';

const STAYS = [
  ['Wohnung in Gràcia', 'Helle Wohnung mit Balkon', '2 Schlafzimmer', '3 Betten', '4,92 (210)', '294 € Gesamtpreis', '#c9b8f2', '#8f7ad6'],
  ['Zimmer in El Raval', 'Ruhiges Zimmer zum Hof', '1 Schlafzimmer', '1 Bett', '4,51 (38)', '186 € Gesamtpreis', '#b8dcf2', '#5f9fcf'],
  ['Loft in El Born', 'Loft mit hohen Decken', '1 Schlafzimmer', '2 Betten', '4,88 (96)', '357 € Gesamtpreis', '#f2d3b8', '#d69a6a'],
  ['Wohnung in Eixample', 'Altbau nahe der Metro', '3 Schlafzimmer', '4 Betten', '4,79 (312)', '522 € Gesamtpreis', '#c3ecd2', '#63b586'],
  ['Studio in Poblenou', 'Studio am Strand', '1 Schlafzimmer', '1 Bett', '4,66 (54)', '267 € Gesamtpreis', '#f2b8c6', '#cf6f87'],
  ['Wohnung in Sants', 'Familienwohnung', '2 Schlafzimmer', '3 Betten', '4,97 (41)', '315 € Gesamtpreis', '#efe6a8', '#c4b44c'],
];
const card = ([title, name, rooms, beds, stars, price, a, b], i) => `<div data-testid="card-container">
<a href="/rooms/${101 + i}?adults=2" aria-label="${name}"><div class="pic" style="background:linear-gradient(135deg,${a},${b})"></div></a>
<div data-testid="listing-card-title">${title}</div><div data-testid="listing-card-name">${name}</div>
<div>${rooms}</div><div>${beds}</div><div>★ ${stars}</div><div data-testid="price-availability-row">${price}</div></div>`;
const search = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Beispielseite</title><style>${base}
header{padding:18px 28px;border-bottom:1px solid #e8e6e1;display:flex;gap:14px;align-items:center;font-size:20px;font-weight:700}
main{display:grid;grid-template-columns:repeat(3,260px);gap:22px 20px;padding:22px 28px}.pic{height:170px;border-radius:14px}
[data-testid="card-container"]{position:relative;font-size:13px;line-height:1.5;color:#55555a;padding:8px}[data-testid="listing-card-title"]{font-weight:600;color:#1d1d1f;margin-top:8px}
[data-testid="price-availability-row"]{font-weight:700;color:#1d1d1f}</style></head>
<body><header>Unterkünfte in Barcelona ${badge}</header><main>${STAYS.map(card).join('')}</main></body></html>`;

const URL_ = 'https://www.airbnb.de/s/Barcelona/homes?adults=2&checkin=2027-05-07&checkout=2027-05-10';
const ctx = await chromium.launchPersistentContext(path.join(tmp, 'profile'), {
  channel: 'chromium', locale: 'de-DE', viewport: { width: 1280, height: 800 }, colorScheme: 'light',
  args: [`--disable-extensions-except=${tmp}/ext`, `--load-extension=${tmp}/ext`, '--lang=de-DE'],
});
let server;
try {
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.request().url() === URL_ ? r.fulfill({ body: search, contentType: 'text/html; charset=utf-8' }) : r.abort());
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = new URL(sw.url()).host;
  await sw.evaluate(() => chrome.storage.local.set({ quick: { budgetNight: 120, wishes: ['whole', 'reviews'] }, settings: { panelPhotos: false, onboarded: true } }));

  const page = await ctx.newPage();
  await page.goto(URL_);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(out, '1-suchseite-1280x800.png') });

  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 340, height: 720 });
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.waitForTimeout(1500);
  const popupShot = (await popup.screenshot()).toString('base64');

  const port = 18500 + Math.floor(Math.random() * 300);
  server = spawn(process.execPath, ['scripts/dev-server.mjs'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((res, rej) => { server.stdout.once('data', res); server.once('exit', rej); });
  const app = await ctx.newPage();
  await app.goto(`http://localhost:${port}/app`);
  await app.fill('#city', 'Rom');
  await app.click('#go');
  await app.waitForSelector('#results article', { timeout: 20000 });
  await app.locator('#results').evaluate(e => e.scrollIntoView());
  await app.waitForTimeout(1500);
  await app.screenshot({ path: path.join(out, '3-viertel-finder-1280x800.png') });

  const compose = async (file, width, height, body) => {
    const p = await ctx.newPage();
    await p.setViewportSize({ width, height });
    await p.setContent(`<!doctype html><meta charset="utf-8"><style>${base}body{width:${width}px;height:${height}px;overflow:hidden;background:linear-gradient(135deg,#f4f1fd,#fbfaf8)}h1,p{margin:0}</style>${body}`);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(out, file) });
  };
  const logo = s => `<img src="data:image/png;base64,${icon}" alt="" width="${s}" height="${s}">`;
  await compose('2-popup-1280x800.png', 1280, 800, `<div style="display:flex;align-items:center;justify-content:center;gap:90px;height:800px">
<div style="width:520px">${logo(72)}<h1 style="font-size:44px;line-height:1.2;margin:20px 0">Deine Auswahl an einem Ort</h1><p style="font-size:21px;line-height:1.5;color:#55555a;margin-bottom:28px">Empfehlungen, Verlauf, 👍/👎 und Notizen. Alles bleibt in deinem Browser.</p>${badge}</div>
<img src="data:image/png;base64,${popupShot}" alt="" width="340" height="720" style="border-radius:14px;box-shadow:0 18px 50px #0003"></div>`);
  await compose('kachel-klein-440x280.png', 440, 280, `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:280px;gap:14px">${logo(84)}<h1 style="font-size:34px">StayMatch</h1><p style="font-size:17px;color:#55555a">Unterkünfte schneller vergleichen</p></div>`);
  await compose('kachel-gross-1400x560.png', 1400, 560, `<div style="display:flex;align-items:center;justify-content:center;gap:56px;height:560px">${logo(160)}<div><h1 style="font-size:76px">StayMatch</h1><p style="font-size:30px;color:#55555a;margin-top:10px">Punkte, Top 3 und Merkzettel für deine Unterkunftssuche</p></div></div>`);
} finally {
  server?.kill();
  await ctx.close();
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`Bilder in ${path.relative(root, out)}/`);
