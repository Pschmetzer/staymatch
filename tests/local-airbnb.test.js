// Plugin-Parser gegen selbst gespeicherte Airbnb-Seiten (Browser: „Seite speichern“, nur HTML). Die Dateien liegen in
// tests/local/airbnb/ (in .gitignore, gehören nie ins Repo: Urheberrecht und persönliche Daten) oder im Ordner
// STAYMATCH_HTML_DIR. Ohne Dateien wird der Test übersprungen. Ausgegeben werden nur Zahlen, nie Seiteninhalt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, polyfillInnerText } = require('./helpers/dom.js');
require('../extension/parse.js');
const P = globalThis.StayMatchParse;

const DIR = process.env.STAYMATCH_HTML_DIR || path.join(__dirname, 'local', 'airbnb');
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => /\.html?$/i.test(f)) : [];
const skip = !JSDOM ? 'jsdom nicht installiert (npm ci --prefix tests)' : !files.length && `keine gespeicherten Seiten in ${DIR}`;

test('gespeicherte Airbnb-Seiten werden gelesen', { skip }, async t => {
  for (const file of files) {
    await t.test(file, () => {
      const win = new JSDOM(fs.readFileSync(path.join(DIR, file), 'utf8'), { url: 'https://www.airbnb.de/s/x/homes' }).window;
      polyfillInnerText(win);
      const doc = win.document, listings = P.parseSearch(doc);
      if (listings.length) { // Suchseite
        const q = P.quality(listings);
        console.log(`${file}: Suchseite`, JSON.stringify(q));
        assert.ok(q.noPrice < q.n, 'keine Unterkunft mit Preis');
        assert.ok(q.noRating < q.n, 'keine Unterkunft mit Sternen');
      } else { // Unterkunftsseite
        const { missing } = P.roomDiagnose(doc), photos = P.photoCount(doc, null);
        console.log(`${file}: Unterkunftsseite, fehlende Abschnitte: ${missing.join(', ') || 'keine'}, Fotos: ${photos ?? 'unbekannt'}`);
        assert.ok(missing.length < 3, 'weder Beschreibung noch Ausstattung noch Bewertungen lesbar (oder keine Airbnb-Seite)');
      }
      win.close();
    });
  }
});
