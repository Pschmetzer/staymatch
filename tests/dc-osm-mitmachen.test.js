// IDEEN 836–839: Mitmachen bei OpenStreetMap
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('836: Karten mit „Daten dünn“ erklären, wie man Bars und Parks in OSM einträgt', () => {
  const src = read('web/scoring.js');
  assert.match(src, /isThin \? mu\(.+\) \+ osmHowHtml\(a\) : ''/);
  assert.match(src, /class="osmhow"><summary>/);
  assert.match(src, /openstreetmap\.org\/edit\?editor=id#map=18/);
});

test('837: Hinweis auf StreetComplete unter den Ergebnissen', () => {
  const src = read('web/app-extra.js');
  assert.match(src, /href="https:\/\/streetcomplete\.app\/" target="_blank" rel="noopener"/);
  assert.match(src, /id="streetHint">\$\{sc\}/);
});

test('838: OSM-Note erst nach Bestätigung, StayMatch sendet selbst nichts', () => {
  const src = read('web/app-extra.js');
  assert.match(src, /p && \$\('goneOk'\)\.checked\) \{ a\.href = `https:\/\/www\.openstreetmap\.org\/note\/new/);
  assert.match(src, /removeAttribute\('href'\)/);
  assert.match(src, /öffentlicher Hinweis \(Note\)/);
  assert.doesNotMatch(src, /api\/0\.6\/notes/);
});
