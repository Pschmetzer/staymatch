'use strict';
// R6-379 bis R6-385: Crawler-Regeln, Header, JSON-LD und llms.txt
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, 'web', f), 'utf8');

test('R6-379: KI-Crawler sind in robots.txt genannt, begründet und erlaubt', () => {
  const r = read('robots.txt');
  for (const bot of ['GPTBot', 'ClaudeBot', 'Google-Extended', 'PerplexityBot']) assert.ok(r.includes(`User-agent: ${bot}\n`), bot);
  assert.match(r, /^#.*KI-Crawler/);
  assert.doesNotMatch(r, /^Disallow: \/$/m);
});

test('R6-380: /data/ und Plugin-ZIP sind noindex, abrufbar, damit der Header gesehen wird', () => {
  const rules = JSON.parse(read('vercel.json')).headers.filter(r => r.headers.some(h => h.key === 'X-Robots-Tag' && h.value === 'noindex') && !r.has); // Regel nur für *.vercel.app (R7-264) prüft infra.test.js
  const hit = p => rules.some(r => new RegExp(`^${r.source}$`).test(p));
  for (const p of ['/data/index.json', '/data/berlin.json', '/staymatch-plugin.zip', '/staymatch-plugin.zip.sha256']) assert.ok(hit(p), p);
  for (const p of ['/', '/en', '/methodik', '/staedte/berlin', '/llms.txt']) assert.ok(!hit(p), p);
  assert.doesNotMatch(read('robots.txt'), /^Disallow:/m);
});

const ldOf = f => [...read(f).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const j = JSON.parse(m[1]); return j['@graph'] || [j]; });

test('R6-381: JSON-LD mit WebSite, Organization und passender Sprache', () => {
  for (const [f, lang] of [['index.html', 'de'], ['en.html', 'en']]) {
    const ld = ldOf(f), app = ld.find(x => x['@type'] === 'SoftwareApplication'), site = ld.find(x => x['@type'] === 'WebSite');
    assert.ok(ld.some(x => x['@type'] === 'Organization'), f);
    assert.ok(site.publisher && site.inLanguage.includes(lang), f);
    assert.equal(app.inLanguage, lang, f);
    assert.doesNotMatch(app.operatingSystem, /Chrome(?!OS)|Edge|Brave|Web/, f);
  }
});

test('R6-382: softwareVersion im JSON-LD ist die Version aus dem Manifest', () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(root, 'extension', 'manifest.json'), 'utf8'));
  for (const f of ['index.html', 'en.html']) assert.equal(ldOf(f).find(x => x['@type'] === 'SoftwareApplication').softwareVersion, version, f);
});

test('R6-383: noindex-Seiten ohne canonical', () => {
  const h = read('impressum.html');
  assert.match(h, /name="robots" content="noindex"/);
  assert.doesNotMatch(h, /rel="canonical"/);
});

test('R6-384: llms.txt nennt Kurzbeschreibung, Zahlen und die Links', () => {
  const t = read('llms.txt');
  const cities = fs.readdirSync(path.join(root, 'web', 'data')).filter(n => n.endsWith('.json') && n !== 'index.json').length;
  assert.match(t, /^# StayMatch\n\n> /);
  assert.ok(t.includes(`Städte mit vorberechneten Daten: ${cities}\n`));
  for (const u of ['/methodik', '/en/methodology', '/staymatch-plugin.zip', '/staedte', '/staedte/berlin']) assert.ok(t.includes(`(https://staymatch.pro${u})`), u);
});
