// IDEEN 840–844: Formate nach Browser und Land, logische CSS-Eigenschaften
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// Frischer Übersetzungs-Motor mit vorgegebener Browsersprache
function engine(file, languages, lang) {
  const root = { SM_LANG: lang, document: { documentElement: { lang } }, navigator: { languages } };
  new Function('window', 'module', read(file))(root);
  const I = root.StayMatchI18n;
  if (I.setLang) I.setLang(lang);
  return I;
}
const FILES = ['shared/i18n.js', 'web/i18n.js'];

test('840: Datumsformat folgt der Browsersprache, nur wenn sie zur Oberfläche passt', () => {
  for (const f of FILES) {
    assert.equal(engine(f, ['de-CH', 'de'], 'de').locale(), 'de-CH', f);
    assert.equal(engine(f, ['fr-FR', 'en-US'], 'en').locale(), 'en-US', f);
    assert.match(engine(f, ['fr-FR'], 'en').locale(), /^en-GB$/, f);
    assert.match(engine(f, ['en-US'], 'de').locale(), /^de/, f);
  }
});

test('841: Dezimalzeichen kommt aus Intl, Nachkommastellen bleiben', () => {
  const de = engine('shared/i18n.js', ['de-DE'], 'de');
  assert.equal(de.dec('1.0'), '1,0');
  assert.equal(de.dec('4.85'), '4,85');
  assert.equal(de.dec(3), '3');
  assert.equal(de.dec('–'), '–');
  assert.equal(engine('shared/i18n.js', ['de-CH'], 'de').dec('1.5'), '1.5');
  assert.equal(engine('shared/i18n.js', ['en-US'], 'en').dec('1234.5'), '1234.5');
});

test('842: Meilen für USA und Großbritannien, sonst Meter und Kilometer', () => {
  for (const f of FILES) {
    for (const l of ['en-US', 'en-GB']) {
      const I = engine(f, [l], 'en');
      assert.equal(I.dist(235), '0.1 mi', f);
      assert.equal(I.far(2200), '1.4 mi', f);
      assert.equal(I.dist(5), '0.1 mi', f);
    }
    assert.equal(engine(f, ['de-DE'], 'de').dist(235), '235 m', f);
    assert.equal(engine(f, ['de-DE'], 'de').far(2200), '2,2 km', f);
    assert.equal(engine(f, ['en-IE'], 'en').far(2200), '2.2 km', f);
  }
});

test('844: CSS nutzt logische Eigenschaften, damit Rechts-nach-links möglich ist', () => {
  // Bewusst physisch: ziehbares Panel (.box), Pfeile im Foto; die Safe-Area-Ränder stehen nur in padding-Kurzform
  const files = ['web/app.css', 'web/legal.css', 'web/site.css', 'web/vergleich.css', 'web/widget.css', 'extension/popup.html', 'extension/sidepanel.html', 'extension/print.html'];
  for (const f of files) {
    const hit = read(f).match(/(?<![\w-])(?:margin-(?:left|right)|padding-(?:left|right)|border-(?:left|right)[\w-]*)\s*:|text-align:\s*(?:left|right)|float:\s*(?:left|right)/);
    assert.equal(hit && hit[0], null, f);
  }
});

test('845: Offline-Hinweis über dem Suchknopf', () => {
  const src = read('web/app-extra.js');
  assert.match(src, /navigator\.onLine === false \? t\('Du bist offline\./);
  assert.match(src, /addEventListener\('offline', draw\)/);
});
