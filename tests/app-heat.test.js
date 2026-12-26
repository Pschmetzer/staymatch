// Heatmap pro Person (web/app-more.js): sie folgt „Karte zeigt“
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, hasDom, web } = require('./helpers/app-dom.js');

const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const wins = [];
test.after(() => wins.forEach(w => w.close()));

test('Heatmap: Beschriftung und Legende nennen die gewählte Person, „Gruppe“ stellt zurück', dom, async () => {
  const w = bootApp({ storage: { sm_form: { mh: true }, // Karte zu: die Leiste „Karte zeigt“ entsteht dann ohne Leaflet
    sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] } });
  wins.push(w);
  for (const f of ['app-extra.js', 'gruppe.js', 'insights.js', 'app-more.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  await search(w, 'Barcelona');
  const $ = id => w.document.getElementById(id), pick = v => { $('mapWho').value = v; $('mapWho').dispatchEvent(new w.Event('change')); };
  $('heatOn').checked = true; $('heatOn').dispatchEvent(new w.Event('change'));
  assert.equal($('heatLabel').textContent, 'Kompromiss-Heatmap');
  pick('0');
  assert.equal($('heatLabel').textContent, 'Heatmap: wo wäre Lena glücklich?');
  assert.match($('pointOut').textContent, /passt Lena gut.*Veto von Lena/);
  pick('g');
  assert.equal($('heatLabel').textContent, 'Kompromiss-Heatmap');
});
