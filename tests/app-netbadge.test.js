// R5-168: Anzeige, welche fremden Server gerade angefragt werden.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch {}

test('netBadge nennt laufende fremde Abrufe und räumt danach auf', { skip: !JSDOM }, async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'app-extra.js'), 'utf8');
  const block = src.slice(src.indexOf('// R5-168'));
  const w = new JSDOM('<p id="status"></p>', { url: 'https://staymatch.pro/app', runScripts: 'outside-only' }).window;
  const timers = []; w.setTimeout = f => timers.push(f);
  let finish; w.fetch = () => new Promise(r => { finish = r; });
  w.eval(block);
  const badge = () => w.document.getElementById('netBadge').textContent;
  assert.match(badge(), /kein fremder Server/);
  w.fetch('/data/index.json');
  assert.match(badge(), /kein fremder Server/, 'eigene Herkunft zählt nicht');
  const p = w.fetch('https://nominatim.openstreetmap.org/search?q=x');
  assert.equal(badge(), 'Gerade kontaktiert: nominatim.openstreetmap.org (Ortssuche)');
  finish({}); await p;
  timers.splice(0).forEach(f => f());
  assert.match(badge(), /kein fremder Server/);
});
