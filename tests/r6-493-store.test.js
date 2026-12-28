// R6-493: Die Kurzbeschreibung in STORE.md ist die aus der Erweiterung. Längen (Name ≤75, Text ≤132) prüft ext-i18n-keys.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('STORE.md: Kurzbeschreibung DE und EN wortgleich mit extDesc aus _locales, höchstens 132 Zeichen', () => {
  const store = read('STORE.md');
  for (const [lang, label] of [['de', 'Kurzbeschreibung'], ['en', 'Short description']]) {
    const m = new RegExp(`^\\*\\*${label} \\(.*?\\):\\*\\* (.+)$`, 'm').exec(store);
    assert.ok(m, `STORE.md: Zeile „${label}“ fehlt`);
    assert.equal(m[1].trim(), JSON.parse(read(`extension/_locales/${lang}/messages.json`)).extDesc.message, lang);
    assert.ok(m[1].trim().length <= 132, `${lang}: ${m[1].trim().length} Zeichen`);
  }
});
