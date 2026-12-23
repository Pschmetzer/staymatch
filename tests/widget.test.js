// Einbettbares Widget (web/widget.html + widget.js): gleiche Wertung wie die App, klare Meldungen, keine Fremddienste.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, hasDom, web } = require('./helpers/app-dom.js');

const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const read = f => fs.readFileSync(path.join(web, f), 'utf8');

async function widget(query) {
  const { JSDOM } = require('jsdom');
  const w = new JSDOM(read('widget.html'), { url: 'https://staymatch.pro/widget' + query, runScripts: 'outside-only' }).window;
  w.requests = [];
  w.fetch = async u => {
    w.requests.push(String(u));
    const p = path.join(web, String(u).split('?')[0]);
    if (!String(u).startsWith('/data/') || !fs.existsSync(p)) return { ok: false, status: 404 };
    return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
  };
  for (const f of ['core.js', 'i18n.js', 'scoring.js', 'widget.js']) w.eval(read(f) + `\n//# sourceURL=${f}`);
  await until(() => !w.document.getElementById('w').textContent.includes('wird geladen'));
  return w;
}
const text = w => w.document.getElementById('w').textContent;

test('Widget zeigt für Platz 1 der App denselben Namen und dieselbe Wertung', dom, async () => {
  const app = bootApp({ storage: { sm_people: [{ name: 'Ich', type: 'party' }] } });
  await search(app, 'Rom');
  const card = app.document.getElementById('area-0');
  const name = card.querySelector('h3, h2, .rank-num').textContent.replace(/^\s*\d+\.\s*|\s*[♡♥]\s*$/g, '').trim();
  const score = card.querySelector('.score').textContent.match(/\d+/)[0];
  const w = await widget(`?c=Rom&a=${encodeURIComponent(name)}&t=party`);
  assert.equal(w.document.querySelector('h1').textContent, name);
  assert.equal(w.document.querySelector('.big').firstChild.textContent, score);
  assert.equal(w.document.querySelector('.cta').href, 'https://staymatch.pro/app?c=Rom&t=party');
});

test('Widget ohne Typ: Tabelle je Reisetyp, absteigend, mit Quellenangabe; Alias-Stadt und Englisch', dom, async () => {
  const w = await widget('?c=Lisbon&a=alfama&lang=en&theme=dark');
  assert.equal(w.document.querySelector('h1').textContent, 'Alfama');
  const scores = [...w.document.querySelectorAll('tbody td')].map(td => Number(td.textContent));
  assert.equal(scores.length, Object.keys(w.StayMatch.PRESETS).length);
  assert.ok(scores.every(s => s >= 0 && s <= 100));
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  assert.match(text(w), /OpenStreetMap/);
  assert.match(text(w), /ODbL/);
  assert.match(w.document.querySelector('.cta').href, /^https:\/\/staymatch\.pro\/en\/app\?c=/);
  assert.equal(w.document.documentElement.dataset.theme, 'dark');
  assert.ok(w.requests.every(u => u.startsWith('/data/')), w.requests.join());
});

test('Widget: fehlende Angaben, unbekannte Stadt und unbekanntes Viertel; Eingaben bleiben Text', dom, async () => {
  assert.match((await widget('')).document.querySelector('pre').textContent, /<iframe src="https:\/\/staymatch\.pro\/widget\?c=Lissabon&a=Alfama"/);
  assert.match(text(await widget('?c=Atlantis&a=x')), /keine Widget-Daten/);
  const w = await widget(`?c=Rom&a=${encodeURIComponent('<img src=x onerror=alert(1)>')}&t=__proto__`);
  assert.match(text(w), /nicht gefunden/);
  assert.equal(w.document.querySelector('img'), null);
});
