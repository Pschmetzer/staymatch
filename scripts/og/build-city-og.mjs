#!/usr/bin/env node
// Erzeugt aus scripts/og/og.html je Stadt und Sprache ein Vorschaubild (1200 × 630) nach web/media/og/.
// Braucht Playwright mit Chromium (keine Abhängigkeit des Repos, z. B. `npm i -g playwright`).
// Aufruf: node scripts/og/build-city-og.mjs   danach: node scripts/build-city-pages.mjs
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { enName } from '../build-city-pages.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const data = path.join(root, 'web', 'data'), out = path.join(root, 'web', 'media', 'og');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const file of readdirSync(data).filter(f => f.endsWith('.json') && f !== 'index.json').sort()) {
  const key = file.replace(/\.json$/, ''), d = JSON.parse(readFileSync(path.join(data, file), 'utf8'));
  for (const [lang, name, suffix] of [['de', d.city, ''], ['en', enName(key, d), '-en']]) {
    const url = pathToFileURL(path.join(root, 'scripts', 'og', 'og.html'));
    url.search = new URLSearchParams({ city: name, lang }).toString();
    await page.goto(url.href);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, `${key}${suffix}.jpg`), type: 'jpeg', quality: 72 });
  }
}
await browser.close();
