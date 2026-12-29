// R6-477: rendert die Bilder für den Chrome Web Store nach store/{de,en}/ (Maße: siehe SHOTS, Test: tests/r6-477-store-bilder.test.js).
// Gezeigt wird die echte Erweiterung bzw. der echte Viertel-Finder auf einer selbst gebauten Beispielseite (kein Airbnb, kein Logo).
// Braucht Playwright mit Chromium (nicht Teil des Repos): npm i -g playwright && NODE_PATH=$(npm root -g) node scripts/store-images.mjs
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const b64 = (f) => readFileSync(join(root, f)).toString('base64');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const manifest = JSON.parse(read('extension/manifest.json'));
const CONTENT = manifest.content_scripts.find((c) => c.js.includes('content-common.js')).js;

const L = {
  de: { example: 'Beispiel', tag: 'Die passende Unterkunft in Minuten finden', sub: 'Bewertet jede Unterkunft nach Budget, Sternen und Wünschen.', head: 'Unterkünfte in Barcelona', total: 'Gesamtpreis', beds: 'Betten', bedroom: 'Schlafzimmer', bedrooms: 'Schlafzimmer', fav: 'Gäste-Favorit', locale: 'de-DE',
    names: ['Helle Altbauwohnung mit Balkon', 'Ruhiges Loft im Innenhof', 'Studio nahe Metro', 'Dachwohnung mit Terrasse', 'Familienwohnung am Park', 'Kleines Apartment im Zentrum'], popupHead: 'Deine Merkliste, lokal im Browser' },
  en: { example: 'Example', tag: 'Find the right stay in minutes', sub: 'Scores every listing by budget, stars and your wishes.', head: 'Stays in Barcelona', total: 'total', beds: 'beds', bedroom: 'bedroom', bedrooms: 'bedrooms', fav: 'Guest favourite', locale: 'en-GB',
    names: ['Bright old-town flat with balcony', 'Quiet courtyard loft', 'Studio near the metro', 'Top floor flat with terrace', 'Family apartment by the park', 'Small central apartment'], popupHead: 'Your shortlist, stored in your browser' },
};
const CARDS = [[111, 600, '4.92', 210, 5, 2, true], [222, 450, '4.80', 80, 4, 2], [333, 900, '4.50', 12, 2, 1], [444, 520, '4.85', 150, 4, 2], [555, 780, '4.70', 64, 6, 3], [666, 390, '4.40', 31, 2, 1]];
const HUES = [18, 205, 140, 262, 40, 330];
// Gezeichnete Platzhalterbilder statt Fotos: nichts Fremdes im Store
const art = (i) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><rect width="400" height="260" fill="hsl(${HUES[i]},55%,82%)"/><rect x="40" y="70" width="170" height="190" fill="hsl(${HUES[i]},35%,55%)"/><rect x="220" y="110" width="140" height="150" fill="hsl(${HUES[i]},40%,42%)"/>${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${60 + c * 48}" y="${92 + r * 50}" width="26" height="30" rx="3" fill="#fff" opacity=".85"/>`).join('')).join('')}<circle cx="340" cy="52" r="26" fill="#fff" opacity=".8"/></svg>`;

// Beispiel-Suchseite mit den testid-Attributen, die die Erweiterung liest
function searchPage(t) {
  const cards = CARDS.map(([id, price, rating, count, beds, rooms, fav], i) => `<div data-testid="card-container"><a href="/rooms/${id}?adults=4"><img src="https://a0.muscache.com/${i}.svg" alt=""></a>
<div data-testid="listing-card-title"><b>${i % 2 ? 'Loft' : 'Apartment'} · Gràcia</b></div><div data-testid="listing-card-name">${t.names[i]}</div>
<div>${rooms} ${rooms === 1 ? t.bedroom : t.bedrooms}</div><div>${beds} ${t.beds}</div><div>★ ${rating} (${count})</div><div data-testid="price-availability-row"><b>${price} € ${t.total}</b></div>${fav ? `<div>${t.fav}</div>` : ''}</div>`).join('');
  return `<!doctype html><html lang="${t.locale.slice(0, 2)}"><head><meta charset="utf-8"><style>body{margin:0;font:14px/1.45 system-ui;background:#fff;color:#222}header{padding:18px 32px;border-bottom:1px solid #eee;font-size:20px;font-weight:700}header span{font-size:12px;font-weight:600;background:#222;color:#fff;border-radius:99px;padding:3px 10px;margin-left:12px;vertical-align:2px}
main{display:grid;grid-template-columns:repeat(3,260px);gap:22px;padding:22px 32px}img{width:260px;height:169px;border-radius:12px;display:block}</style></head><body><header>${t.head}<span>${t.example}</span></header><main>${cards}</main></body></html>`;
}

// Ersatz für die Chrome-APIs, nur Arbeitsspeicher
const chromeStub = ([data, lang, version]) => {
  const pick = (k) => (k == null ? { ...data } : Object.fromEntries([].concat(typeof k === 'object' && !Array.isArray(k) ? Object.keys(k) : k).filter((x) => x in data).map((x) => [x, data[x]])));
  const area = { get: async (k) => structuredClone(pick(k)), set: async (o) => { Object.assign(data, o); }, remove: async (k) => { for (const x of [].concat(k)) delete data[x]; }, clear: async () => {} };
  window.chrome = { storage: { local: area, session: area, onChanged: { addListener() {} } }, i18n: { getUILanguage: () => lang, getMessage: () => '' },
    runtime: { id: 'store-images', getManifest: () => ({ version }), getURL: (p) => p, sendMessage: async () => {}, onMessage: { addListener() {} } },
    tabs: { query: async () => [], sendMessage: async () => {}, create() {} }, permissions: { contains: async () => false, request: async () => false }, commands: { getAll: async () => [] } };
};
const TRIP = { savedAt: Date.now(), city: 'Barcelona', people: ['A', 'B', 'C', 'D'], nights: 4, budget: 2400, checkin: '2099-05-01', checkout: '2099-05-05', areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 82, min: 70, minName: 'B' }, { name: 'El Born', lat: 41.385, lon: 2.182, total: 79, min: 65, minName: 'C' }] };
const history = (t) => Object.fromEntries(CARDS.slice(0, 4).map(([id, price, rating, count], i) => [`l:${id}`, { id: String(id), url: `https://www.airbnb.de/rooms/${id}`, title: t.names[i], location: 'Gràcia, Barcelona', price, total: price, nights: 4, rating: +rating, count, seen: Date.now() - i * 3600e3, liked: i < 2 ? true : undefined, score: 92 - i * 7, checkin: '2099-05-01', checkout: '2099-05-05', adults: 4 }]));

const browser = await chromium.launch();
async function context(lang, size, serve) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, locale: L[lang].locale, colorScheme: 'light', serviceWorkers: 'block' });
  await ctx.route('**/*', (route) => serve(new URL(route.request().url()), route));
  return ctx;
}
const file = (route, path) => (existsSync(path) ? route.fulfill({ body: readFileSync(path), contentType: TYPES[extname(path)] || 'application/octet-stream' }) : route.fulfill({ status: 404, body: '' }));
const shoot = (page, out) => page.screenshot({ path: join(root, out), animations: 'disabled' });
const SIZE = { width: 1280, height: 800 };

async function searchShot(lang, out) {
  const t = L[lang];
  const ctx = await context(lang, SIZE, (u, route) => {
    if (u.hostname === 'a0.muscache.com') return route.fulfill({ body: art(+u.pathname.slice(1, 2) || 0), contentType: 'image/svg+xml' });
    if (u.hostname === 'www.airbnb.de') return route.fulfill({ body: searchPage(t), contentType: 'text/html; charset=utf-8' });
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.addInitScript(chromeStub, [{ trip: TRIP, settings: { lang } }, lang, manifest.version]);
  await page.goto('https://www.airbnb.de/s/Barcelona/homes?checkin=2099-05-01&checkout=2099-05-05&adults=4');
  for (const f of CONTENT) await page.addScriptTag({ content: read(join('extension', f)) });
  await page.waitForTimeout(2500);
  await shoot(page, out);
  await ctx.close();
}

// Popup auf neutralem Grund, mit Überschrift: so sieht man, dass es das Fenster aus der Leiste ist
async function popupShot(lang, out) {
  const t = L[lang];
  const ctx = await context(lang, SIZE, (u, route) => {
    if (u.hostname !== 'popup.example') return route.abort();
    if (u.pathname === '/frame') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8"><body style="margin:0;height:800px;display:flex;gap:80px;align-items:center;justify-content:center;background:#f4f1ec;font:18px/1.5 system-ui;color:#1d1d1f"><div style="width:440px"><h1 style="font-size:40px;line-height:1.15;margin:0 0 16px">${t.popupHead}</h1><p>${t.sub}</p><p><b>${t.example}</b></p></div><iframe src="/popup.html" style="width:340px;height:720px;border:0;border-radius:14px;box-shadow:0 18px 60px #0003;background:#fff"></iframe>` });
    return file(route, join(root, 'extension', u.pathname));
  });
  const page = await ctx.newPage();
  await page.addInitScript(chromeStub, [{ ...history(t), trip: TRIP, settings: { lang } }, lang, manifest.version]);
  await page.goto('https://popup.example/frame');
  const frame = page.frameLocator('iframe');
  await frame.locator('[data-tab="all"]').click();
  await page.waitForTimeout(800);
  await shoot(page, out);
  await ctx.close();
}

async function finderShot(lang, out) {
  const web = join(root, 'web');
  const ctx = await context(lang, SIZE, (u, route) => {
    if (u.hostname !== 'staymatch.pro') return route.abort(); // Kartenkacheln und Dienste: nicht nötig
    const p = u.pathname.replace(/\/$/, '');
    return file(route, join(web, extname(p) ? p : (p || '/index') + '.html'));
  });
  const page = await ctx.newPage();
  await page.goto(`https://staymatch.pro${lang === 'en' ? '/en' : ''}/app?c=Barcelona`);
  await page.locator('#go, button[type="submit"]').first().click();
  await page.locator('.area, #results li, #results article').first().waitFor({ timeout: 20000 });
  await page.locator('#results').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await page.evaluate((text) => {
    const tag = document.createElement('div');
    tag.textContent = text;
    tag.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:99999;background:#222;color:#fff;font:600 16px system-ui;border-radius:99px;padding:6px 16px';
    document.body.append(tag);
  }, L[lang].example);
  await page.waitForTimeout(800);
  await shoot(page, out);
  await ctx.close();
}

async function tileShot(lang, size, out) {
  const t = L[lang], s = size.width / 440; // gleiches Layout, die große Kachel nur breiter
  const ctx = await context(lang, size, (u, route) => route.abort());
  const page = await ctx.newPage();
  const big = size.width > 1000;
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${b64('web/fonts/inter-4.001-latin.woff2')}) format('woff2');font-weight:100 900}
body{margin:0;width:${size.width}px;height:${size.height}px;background:linear-gradient(135deg,#e0475b,#9f2740);color:#fff;font-family:Inter,system-ui;display:flex;flex-direction:column;justify-content:center;padding:0 ${big ? 110 : 30}px;box-sizing:border-box}
.logo{display:flex;align-items:center;gap:.4em;font-weight:800;font-size:${big ? 56 : 30}px}.logo img{width:1.25em;height:1.25em;background:#fff;border-radius:.3em}h1{font-size:${big ? 60 : 26}px;line-height:1.15;margin:.6em 0 0;max-width:${big ? 1100 : 390}px}p{font-size:${big ? 28 : 15}px;margin:.7em 0 0;opacity:.95;max-width:${big ? 1000 : 390}px}</style>
<div class="logo"><img src="data:image/svg+xml;base64,${b64('web/favicon.svg')}" alt="">StayMatch</div><h1>${t.tag}</h1><p>${t.sub}</p>`);
  await page.evaluate(() => document.fonts.ready);
  await shoot(page, out);
  await ctx.close();
}

for (const lang of Object.keys(L)) {
  mkdirSync(join(root, 'store', lang), { recursive: true });
  const out = (name) => `store/${lang}/${name}.png`;
  await searchShot(lang, out('screenshot-1-suche'));
  await popupShot(lang, out('screenshot-2-popup'));
  await finderShot(lang, out('screenshot-3-viertel'));
  await tileShot(lang, { width: 440, height: 280 }, out('tile-440x280'));
  await tileShot(lang, { width: 1400, height: 560 }, out('tile-1400x560'));
  console.log(`store/${lang}: 5 Bilder`);
}
await browser.close();
