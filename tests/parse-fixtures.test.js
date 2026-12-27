// R5-138: Suchseiten je Airbnb-Domain und Sprache als datierte Fixtures (tests/fixtures/airbnb/, selbst gebaut, nichts kopiert).
// Sie sichern den Parser gegen eigene Rückschritte. Ob Airbnb die Seite heute noch so schreibt, prüft nur `npm run check:airbnb`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, polyfillInnerText } = require('./helpers/dom.js');
require('../extension/parse.js');
const P = globalThis.StayMatchParse;
const skip = !JSDOM && 'jsdom nicht installiert (npm ci --prefix tests)';

const DIR = path.join(__dirname, 'fixtures', 'airbnb');
const CASES = { 'de-de': ['€', 'Gràcia'], 'en-com': ['$', 'Gràcia'], 'fr-fr': ['€', 'Gràcia'], 'en-co-uk': ['£', 'Gràcia'] };

test('Je Domain/Sprache liegt genau eine datierte Fixture vor', () => {
  const names = fs.readdirSync(DIR).filter(f => f.endsWith('.html'));
  for (const f of names) assert.match(f, /-\d{4}-\d{2}-\d{2}\.html$/);
  assert.deepEqual(names.map(f => f.slice(0, -'-2026-12-25.html'.length)).sort(), Object.keys(CASES).sort());
});

for (const file of fs.readdirSync(DIR).filter(f => f.endsWith('.html'))) {
  const [cur, locality] = CASES[file.replace(/-\d{4}-\d{2}-\d{2}\.html$/, '')];
  test(`Parser liest ${file}: Preis, Einheit, Währung, Sterne, „Neu“, Betten`, { skip }, () => {
    const win = new JSDOM(fs.readFileSync(path.join(DIR, file), 'utf8'), { url: 'https://www.airbnb.de/s/x/homes' }).window;
    polyfillInnerText(win);
    const l = P.parseSearch(win.document);
    assert.equal(l.length, 3);
    const pick = x => [x.totalPrice, x.isTotal, x.currency, x.rating, x.reviewCount, x.isNew, x.bedrooms, x.beds];
    assert.deepEqual(l.map(pick), [
      [1234, true, cur, 4.92, 210, false, 2, 3],
      [80, false, cur, 4.5, 12, false, 1, 1],
      [150, false, cur, null, null, true, 1, 2],
    ]);
    assert.equal(l[0].locality, locality);
    win.close();
  });
}
