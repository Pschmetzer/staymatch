// R6-509: Struktur der statischen Seiten (Beschriftungen, Landmarken, alt, Überschriften, Sprache) mit axe-core in jsdom.
// Seitenskripte laufen nicht. Kontrast braucht Layout und damit einen echten Browser; er ist hier ausgeschaltet.
// app.html mit laufenden Skripten prüft r6-284-axe.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
let JSDOM = null, VirtualConsole = null, axeSource = null;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch {}
const skip = (!JSDOM || !axeSource) && 'jsdom oder axe-core fehlt (npm ci --prefix tests)';

const html = dir => fs.readdirSync(path.join(web, dir)).filter(f => f.endsWith('.html')).map(f => path.posix.join(dir, f));
const pages = ['.', 'en', 'staedte', 'en/cities'].flatMap(html);

test('axe: Seitenliste enthält Startseite, Stadtseiten und 404', () => {
  for (const p of ['index.html', 'en.html', '404.html', 'staedte/berlin.html', 'en/cities/berlin.html']) assert.ok(pages.includes(p), p);
});

for (const page of pages) test(`axe: ${page} ohne Befunde, Sprache passt zum Pfad`, { skip }, async () => {
  // Leere Konsole: jsdom meldet sonst das fehlende Canvas
  const dom = new JSDOM(fs.readFileSync(path.join(web, page), 'utf8'), { url: 'https://staymatch.pro/', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window;
  try {
    assert.equal(w.document.documentElement.lang, /^en[./]/.test(page) ? 'en' : 'de');
    w.eval(axeSource);
    const res = await w.axe.run(w.document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'], rules: { 'color-contrast': { enabled: false } } });
    assert.deepEqual(Array.from(res.violations, v => `${v.id}: ${v.help}: ${Array.from(v.nodes, n => String(n.target)).slice(0, 3).join(', ')}`), []);
  } finally { w.close(); }
});
