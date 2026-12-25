// R5-28 bis R5-30: Index-Schlüssel mit Leerzeichen, Auswahl im Formular, älterer Cache als Rückfall
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const app = fs.readFileSync(__dirname + '/../web/app.js', 'utf8');

test('R5-28: doppelte Leerzeichen und Landeszusatz finden dieselbe Vorab-Datei', () => {
  const idx = JSON.parse(fs.readFileSync(__dirname + '/../web/data/index.json', 'utf8'));
  const f = idx.barcelona;
  assert.ok(f);
  for (const q of ['Barcelona, Spanien', 'Barcelona ,  Spanien', '  Barcelona   (Spanien) ']) assert.equal(SM.cityKeys(q).map(k => idx[k]).find(Boolean), f, q);
  assert.deepEqual(SM.cityKeys('Rom,   Italien').slice(0, 1), ['rom,   italien'.replace(/\s+/g, ' ')]);
});

test('R5-29: gewählter Ort wird ins Feld übernommen, bevor gesucht wird', () => {
  assert.match(app, /\$\('city'\)\.value = choiceLabel\(choices\[\+b\.dataset\.i\]\); saveForm\(\);\s*run\(choices/);
});

test('R5-30: älterer Cache bleibt als Rückfall liegen und wird mit Hinweis gezeigt', () => {
  assert.match(app, /cacheGet\(cacheKey, CACHE_KEEP\)/);
  assert.match(app, /!cacheGet\(k, CACHE_KEEP\)/);
  assert.match(app, /staleNote/);
});

test('R5-30: Rückfallstand schreibt Favoriten nicht um, Hinweis bleibt beim Tippen', () => {
  assert.match(app, /if \(!staleNote\) migrateKeys\(state\.lastData\)/);
  assert.match(app, /lastData\.staleNote/);
});
