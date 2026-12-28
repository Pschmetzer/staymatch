// Demo-Video im Hero (18 s, DE und EN): echtes Plugin auf einer selbst gebauten Beispielseite, kein Airbnb, kein Netz.
// Die Bilder werden Frame für Frame gerendert (seek(t)), deshalb ist die Länge exakt. OpenMontage gehört nicht zum Repo,
// Chromium (Playwright) und ffmpeg reichen.
// Aufruf: npm run build && NODE_PATH="$(npm root -g)" node scripts/hero-video.mjs   (braucht unzip und ffmpeg)
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'web', 'media', 'demo');
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright');
const tmp = mkdtempSync(path.join(tmpdir(), 'sm-hero-'));
const FPS = 25, SECONDS = 18;
const font = readFileSync(path.join(root, 'web', 'fonts', 'inter-4.001-latin.woff2')).toString('base64');
const icon = readFileSync(path.join(root, 'extension', 'icons', '128.png')).toString('base64');
const base = `@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,sans-serif;color:#1d1d1f;background:#fbfaf8}`;

// Titel, Name, Schlafzimmer, Betten, Sterne (Anzahl), Gesamtpreis in €, Farben
const STAYS = [
  [['Wohnung in Gràcia', 'Helle Wohnung mit Balkon'], ['Apartment in Gràcia', 'Bright flat with balcony'], 2, 3, 4.92, 210, 294, '#c9b8f2', '#8f7ad6'],
  [['Zimmer in El Raval', 'Ruhiges Zimmer zum Hof'], ['Room in El Raval', 'Quiet room to the courtyard'], 1, 1, 4.51, 38, 186, '#b8dcf2', '#5f9fcf'],
  [['Loft in El Born', 'Loft mit hohen Decken'], ['Loft in El Born', 'Loft with high ceilings'], 1, 2, 4.88, 96, 357, '#f2d3b8', '#d69a6a'],
  [['Wohnung in Eixample', 'Altbau nahe der Metro'], ['Apartment in Eixample', 'Old building near the metro'], 3, 4, 4.79, 312, 522, '#c3ecd2', '#63b586'],
  [['Studio in Poblenou', 'Studio am Strand'], ['Studio in Poblenou', 'Studio by the beach'], 1, 1, 4.66, 54, 267, '#f2b8c6', '#cf6f87'],
  [['Wohnung in Sants', 'Familienwohnung'], ['Apartment in Sants', 'Family flat'], 2, 3, 4.97, 41, 315, '#efe6a8', '#c4b44c'],
];
const L = {
  de: { locale: 'de-DE', suffix: '', head: 'Unterkünfte in Barcelona', badge: 'Beispiel', bed: ['Schlafzimmer', 'Schlafzimmer'], beds: ['Bett', 'Betten'], price: p => `${p} € Gesamtpreis`, stars: (s, n) => `★ ${s.toFixed(2).replace('.', ',')} (${n})`,
    captions: ['Du suchst wie immer auf Airbnb', 'StayMatch gibt jeder Unterkunft Punkte', 'Die Top 3 stehen oben, mit Begründung', 'Kostenlos, ohne Konto, ohne Tracking'] },
  en: { locale: 'en-US', suffix: '-en', head: 'Stays in Barcelona', badge: 'Example', bed: ['bedroom', 'bedrooms'], beds: ['bed', 'beds'], price: p => `€${p} total`, stars: (s, n) => `★ ${s.toFixed(2)} (${n})`,
    captions: ['You search Airbnb as usual', 'StayMatch scores every place', 'The top 3 are listed first, with reasons', 'Free, no account, no tracking'] },
};
const page_ = (lang) => {
  const t = L[lang];
  const card = ([de, en, rooms, beds, stars, n, price, a, b], i) => {
    const [title, name] = lang === 'de' ? de : en;
    return `<div data-testid="card-container"><a href="/rooms/${101 + i}?adults=2" aria-label="${name}"><div class="pic" style="background:linear-gradient(135deg,${a},${b})"></div></a>
<div data-testid="listing-card-title">${title}</div><div data-testid="listing-card-name">${name}</div>
<div>${rooms} ${t.bed[+(rooms > 1)]}</div><div>${beds} ${t.beds[+(beds > 1)]}</div><div>${t.stars(stars, n)}</div><div data-testid="price-availability-row">${t.price(price)}</div></div>`;
  };
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${t.badge}</title><style>${base}
header{padding:18px 28px;border-bottom:1px solid #e8e6e1;font-size:20px;font-weight:700}header span{background:#1d1d1f;color:#fff;border-radius:999px;padding:4px 12px;font-size:13px;margin-left:12px;vertical-align:2px}
main{display:grid;grid-template-columns:repeat(3,260px);gap:22px 20px;padding:22px 28px}.pic{height:170px;border-radius:14px}
[data-testid="card-container"]{position:relative;font-size:13px;line-height:1.5;color:#55555a;padding:8px}[data-testid="listing-card-title"]{font-weight:600;color:#1d1d1f;margin-top:8px}
[data-testid="price-availability-row"]{font-weight:700;color:#1d1d1f}</style></head>
<body><header>${t.head} <span>${t.badge}</span></header><main>${STAYS.map(card).join('')}</main></body></html>`;
};

// Bühne: vier Szenen mit Überblendung und leichtem Zoom; seek(sekunde) ist rein von t abhängig
const stage = (lang, plain, scored) => `<!doctype html><meta charset="utf-8"><style>${base}
body{width:960px;height:540px;overflow:hidden;background:#fbfaf8}
.shot{position:absolute;left:0;top:0;width:960px;opacity:0;transform-origin:100% 0}
#end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;opacity:0;background:linear-gradient(135deg,#f4f1fd,#fbfaf8);font-size:48px;font-weight:700}
#cap{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);white-space:nowrap;background:#1d1d1f;color:#fff;border-radius:999px;padding:12px 24px;font:600 22px Inter}
</style><img class="shot" id="a" src="data:image/png;base64,${plain}"><img class="shot" id="b" src="data:image/png;base64,${scored}">
<div id="end"><img src="data:image/png;base64,${icon}" width="96" height="96" alt="">StayMatch</div><div id="cap"></div>
<script>
const C=${JSON.stringify(L[lang].captions)}, $=id=>document.getElementById(id), clamp=x=>Math.max(0,Math.min(1,x)), ease=x=>x*x*(3-2*x);
window.seek=t=>{
  $('a').style.opacity=t<5?1:0; $('a').style.transform='scale('+(1+.04*clamp(t/4.5))+')';
  $('b').style.opacity=clamp((t-4.2)/.8);
  const p=ease(clamp((t-9)/1.8)), k=1+.3*p; // Fahrt auf den ersten Platz mit Preis und Gründen
  $('b').style.transform='translateY('+(-620*k*p)+'px) scale('+k+')';
  $('end').style.opacity=clamp((t-14.6)/.6);
  const i=t<4.5?0:t<9.5?1:t<14.6?2:3, from=[0,4.5,9.5,14.6][i];
  $('cap').textContent=C[i]; $('cap').style.opacity=clamp((t-from)/.35);
};
seek(0);
</script>`;

try {
  execFileSync('unzip', ['-q', path.join(root, 'web', 'staymatch-plugin.zip'), '-d', path.join(tmp, 'ext')]);
  for (const [lang, t] of Object.entries(L)) {
    const size = { width: 960, height: 540 }, html = page_(lang);
    const url = `https://www.airbnb.${lang === 'de' ? 'de' : 'com'}/s/Barcelona/homes?adults=2&checkin=2027-05-07&checkout=2027-05-10`;
    const plainBrowser = await chromium.launch();
    let plain;
    try {
      const p = await plainBrowser.newPage({ viewport: size, deviceScaleFactor: 2 });
      await p.setContent(html);
      await p.evaluate(() => document.fonts.ready);
      plain = (await p.screenshot()).toString('base64');
    } finally { await plainBrowser.close(); }

    const ctx = await chromium.launchPersistentContext(path.join(tmp, 'profile-' + lang), {
      channel: 'chromium', locale: t.locale, viewport: { ...size, height: 1000 }, deviceScaleFactor: 2, colorScheme: 'light', env: { ...process.env, LANGUAGE: t.locale },
      args: [`--disable-extensions-except=${tmp}/ext`, `--load-extension=${tmp}/ext`, `--lang=${t.locale}`],
    });
    let scored;
    try {
      await ctx.route(/^https?:/, r => r.request().url() === url ? r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }) : r.abort());
      const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
      await sw.evaluate(() => chrome.storage.local.set({ quick: { budgetNight: 120, wishes: ['whole', 'reviews'] }, settings: { panelPhotos: false, onboarded: true } }));
      const p = await ctx.newPage();
      await p.goto(url);
      await p.waitForTimeout(3000);
      scored = (await p.screenshot()).toString('base64');
      if (process.env.HERO_DEBUG) writeFileSync(path.join(process.env.HERO_DEBUG, `scored-${lang}.png`), Buffer.from(scored, 'base64'));
    } finally { await ctx.close(); }

    const browser = await chromium.launch();
    const frames = path.join(tmp, 'frames-' + lang);
    mkdirSync(frames);
    try {
      const p = await browser.newPage({ viewport: size });
      await p.setContent(stage(lang, plain, scored));
      await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
      for (let f = 0; f < FPS * SECONDS; f++) {
        await p.evaluate(s => window.seek(s), f / FPS);
        writeFileSync(path.join(frames, String(f).padStart(4, '0') + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 92 }));
      }
      await p.evaluate(() => window.seek(7));
      writeFileSync(path.join(frames, 'poster.png'), await p.screenshot());
    } finally { await browser.close(); }
    const ff = args => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
    ff(['-framerate', String(FPS), '-i', path.join(frames, '%04d.jpg'), '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', path.join(out, `hero${t.suffix}.mp4`)]);
    ff(['-i', path.join(frames, 'poster.png'), '-quality', '80', path.join(out, `hero${t.suffix}.webp`)]);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`Videos in ${path.relative(root, out)}/`);
