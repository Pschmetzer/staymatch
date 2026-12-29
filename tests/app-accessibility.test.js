// R5-65 bis R5-74: Endbeschriftungen der Regler, Teilen-Hinweis sichtbar, Fokus auf die Zusammenfassung,
// Kartenfilter mit Vorbelegung, Sticky-Karte. Prüft Quelltext (kein Browser nötig).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const read = (f) => fs.readFileSync(path.join(web, f), 'utf8');

test('R5-66: Fairness-Regler hat sichtbare Endbeschriftungen, auch auf Englisch', () => {
  const de = read('app.html'), en = read('en/app.html');
  assert.match(de, /id="fair"[^>]*>\s*<div class="ends" aria-hidden="true"><span>nur Schnitt<\/span><span>nur unzufriedenste Person<\/span>/);
  assert.match(en, /<span>average only<\/span><span>least happy person only<\/span>/);
});

test('R5-66: Wunsch-Regler zeigen „stört“ und „wichtig“ an den Enden', () => {
  assert.match(read('app.js'), /class="ends tend" aria-hidden="true"><span>← \$\{t\('stört'\)\}<\/span><span>\$\{t\('wichtig'\)\} →<\/span>/);
});

test('R5-65: der Teilen-Hinweis steht sichtbar im Text, nicht nur im title', () => {
  const de = read('app.html');
  assert.doesNotMatch(de, /id="share"[^>]*title=/);
  assert.match(de, /id="share"[^>]*aria-describedby="shareHint"/);
  assert.match(de, /id="shareHint">Mit dem Link öffnest du deine Suche/);
});

test('R5-68: nach der Suche geht der Fokus auf die Zusammenfassung', () => {
  const js = read('app.js');
  assert.match(js, /if \(state\.lastView && !ready\) \$\('status'\)\.focus\(\{ preventScroll: true \}\)/);
  assert.match(read('app.html'), /id="status"[^>]*tabindex="-1"/);
});

test('R5-74: Kartenfilter starten mit den Kategorien der Gruppe, Karte klebt nur auf hohen breiten Fenstern', () => {
  assert.match(read('app.js'), /buildMapBar\.seeded/);
  assert.match(read('app.css'), /@media \(min-width:901px\) and \(min-height:820px\) \{ #mapSection \{ position:sticky/);
});

test('R5-74: geteilte Kartenfilter gelten als vorbelegt, der Sprunglink landet nicht unter der Sticky-Karte', () => {
  assert.match(read('app.js'), /if \(mapPending\) \{ buildMapBar\.seeded = true;/);
  assert.match(read('app.css'), /#results \{ scroll-margin-top:600px; \}/);
});
