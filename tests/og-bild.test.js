// R6-430: Jede Sprache bekommt ihr eigenes Vorschaubild (die Schrift steckt im Bild).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');

test('Vorschaubild passt zur Sprache der Seite', () => {
  const pages = fs.readdirSync(web, { recursive: true }).map(String).filter((f) => f.endsWith('.html'));
  let checked = 0;
  for (const f of pages) {
    const html = fs.readFileSync(path.join(web, f), 'utf8');
    const used = [...html.matchAll(/\/og(-en)?\.jpg/g)].map((m) => m[1] || '');
    if (!used.length) continue;
    const want = /<html lang="en"/.test(html) ? '-en' : '';
    for (const u of used) assert.equal(u, want, `${f}: falsches Vorschaubild`);
    checked++;
  }
  assert.ok(checked > 10, `nur ${checked} Seiten geprüft`);
  for (const f of ['og.jpg', 'og-en.jpg']) assert.ok(fs.existsSync(path.join(web, f)), f);
});
