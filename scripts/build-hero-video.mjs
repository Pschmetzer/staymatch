// Baut das Demo-Video im Hero (media/demo/hero*.mp4): Titelkarte + Aufnahme des Plugins (ablauf*.mp4) + Schlusskarte.
// Braucht ffmpeg und Playwright: node scripts/build-hero-video.mjs
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const font = readFileSync('web/fonts/inter-latin.woff2').toString('base64');
const CARDS = {
  '': { intro: ['Die Airbnb-Suche,', 'nach deinen Wünschen bewertet.'], end: ['Top 3 mit Begründung.', 'Kostenlos, ohne Konto: staymatch.pro'] },
  '-en': { intro: ['Your Airbnb search,', 'scored by what you want.'], end: ['Top 3, with reasons.', 'Free, no account: staymatch.pro/en'] },
};
const dir = mkdtempSync(join(tmpdir(), 'hero-'));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  for (const [lang, cards] of Object.entries(CARDS)) {
    for (const [name, [big, small]] of Object.entries(cards)) {
      await page.setContent(`<style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font})}body{margin:0;height:540px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;background:#0b0b0d;color:#f4f4f6;font-family:Inter,sans-serif;text-align:center}b{color:#9d8cff;font-size:24px}h1{margin:0;font-size:52px;letter-spacing:-.02em}p{margin:0;font-size:28px;color:#a3a3ad}</style><b>StayMatch</b><h1>${big}</h1><p>${small}</p>`);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(dir, `${name}${lang}.png`) });
    }
    const card = (name, s) => ['-loop', '1', '-framerate', '20', '-t', String(s), '-i', join(dir, `${name}${lang}.png`)];
    const norm = (i) => `[${i}:v]scale=960:540,setsar=1,fps=20,format=yuv420p[v${i}]`;
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...card('intro', 2.5), '-i', `web/media/demo/ablauf${lang}.mp4`, ...card('end', 3),
      '-filter_complex', `${[0, 1, 2].map(norm).join(';')};[v0][v1][v2]concat=n=3:v=1:a=0[out]`,
      '-map', '[out]', '-c:v', 'libx264', '-crf', '28', '-preset', 'veryslow', '-movflags', '+faststart', '-map_metadata', '-1', `web/media/demo/hero${lang}.mp4`]);
  }
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
