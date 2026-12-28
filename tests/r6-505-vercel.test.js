// R6-505: vercel.json: jede Header-Regel (und jede Alternative darin) trifft mindestens eine Adresse; cleanUrls bleibt an.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const vercel = JSON.parse(fs.readFileSync(path.join(web, 'vercel.json'), 'utf8'));

const walk = (dir, base = '') => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name), `${base}/${d.name}`) : [`${base}/${d.name}`]));
// Adressen, wie Vercel sie mit cleanUrls und trailingSlash:false ausliefert: /x.html nur als /x
const urls = walk(web).map((f) => (f.endsWith('.html') ? f.replace(/\.html$/, '').replace(/\/index$/, '') || '/' : f));
const matches = (source) => urls.filter((u) => new RegExp(`^${source}$`).test(u));
// „/(fonts|vendor)/(.*)“ → „/fonts/(.*)“ und „/vendor/(.*)“; nur einfache Gruppen ohne Verschachtelung
function branches(source) {
  const m = /\((?!\?)([^()]*\|[^()]*)\)/.exec(source);
  if (!m) return [source];
  return m[1].split('|').flatMap((alt) => branches(source.slice(0, m.index) + alt + source.slice(m.index + m[0].length)));
}

test('vercel.json: cleanUrls an, kein Schrägstrich am Ende', () => {
  assert.equal(vercel.cleanUrls, true);
  assert.equal(vercel.trailingSlash, false);
  // Mit cleanUrls gibt es keine .html-Adressen: Regeln und Ziele dürfen keine nennen
  for (const s of [...vercel.headers.map((r) => r.source), ...vercel.redirects.flatMap((r) => [r.source, r.destination])]) assert.doesNotMatch(s, /html/, s);
});

test('vercel.json: jede Header-Regel und jede Alternative darin trifft eine Datei in web/', () => {
  const dead = vercel.headers.flatMap((r) => branches(r.source)).filter((s) => matches(s).length === 0);
  assert.deepEqual(dead, []);
});

test('Gegenprobe: ein Tippfehler in einer Alternative fällt auf', () => {
  assert.deepEqual(branches('/(fonts|vendr)/(.*)').filter((s) => matches(s).length === 0), ['/vendr/(.*)']);
});
