// R6-508: der offene Punkt „Impressum ausfüllen“ steht in jedem Testlauf sichtbar als TODO, ohne ihn rot zu machen.
// Im Release-Job (IMPRESSUM_STRICT=1) ist er ein echter Fehler.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const todo = !process.env.IMPRESSUM_STRICT && 'web/impressum.html: Name, Anschrift und Kontakt eintragen';

test('Impressum ohne TODO', { todo }, () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'impressum.html'), 'utf8');
  const open = html.match(/TODO|Platzhalter/g) || [];
  assert.equal(open.length, 0, `web/impressum.html hat noch ${open.length} Platzhalter`);
});
