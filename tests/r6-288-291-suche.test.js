// R6-288 (Neuversuch bei 429/504), R6-289 (Tab-Titel und ?c=), R6-291 (Gruppe in zwei Tabs)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../web/core.js');
const { bootApp, search, until, tick, hasDom, web } = require('./helpers/app-dom.js');

const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const wins = [];
test.after(() => wins.forEach(w => w.close()));
function boot(opt) {
  const w = bootApp(opt); wins.push(w);
  w.eval(fs.readFileSync(path.join(web, 'app-extra.js'), 'utf8'));
  return w;
}

const row = (lat, lon, tags) => C.FIELDS.map(f => f === 'lat' ? lat : f === 'lon' ? lon : tags[f] || '').join('|');
function cityCsv() {
  const r = [];
  for (const [name, lat] of [['Nordviertel', 50.01], ['Südviertel', 49.99]]) {
    r.push(row(lat, 10, { place: 'suburb', name }));
    for (let i = 0; i < 12; i++) r.push(row(lat + i * 0.0002, 10, { amenity: i % 2 ? 'bar' : 'restaurant', name: `${name} ${i}` }));
  }
  return '@lat|@lon|' + C.FIELDS.slice(2).join('|') + '\n' + r.join('\n') + '\n';
}
const HIT = [{ lat: '50', lon: '10', boundingbox: ['49.95', '50.05', '9.95', '10.05'], display_name: 'Testhausen, Land', importance: 0.6 }];
// state.busy: Overpass antwortet mit 429
const net = state => async u => {
  if (u.startsWith('https://nominatim.openstreetmap.org/')) return { ok: true, status: 200, json: async () => HIT };
  if (!C.OVERPASS_SERVERS.includes(u)) return undefined;
  state.calls = (state.calls || 0) + 1;
  return state.busy ? { ok: false, status: 429, text: async () => 'rate limited' } : { ok: true, status: 200, text: async () => cityCsv() };
};
// Uhr des Fensters vorstellen, statt 60 s zu warten
const clock = state => w => { const real = w.Date.now.bind(w.Date); w.Date.now = () => real() + (state.skew || 0); };

test('429: Countdown, nach 60 s genau ein automatischer Neuversuch', dom, async () => {
  const state = { busy: true };
  const w = boot({ fetch: net(state), beforeScripts: clock(state) });
  const $ = id => w.document.getElementById(id);
  await search(w, 'Testhausen');
  assert.match($('status').textContent, /überlastet.*automatisch noch einmal/);
  assert.equal($('retryWait').hidden, false);
  assert.match($('retryWait').textContent, /Neuer Versuch in (60|59) s/);
  const first = state.calls;
  state.skew = 61000;
  await until(() => state.calls > first && !$('go').disabled);
  await tick(20);
  assert.equal($('retryWait').hidden, true, 'nach dem Neuversuch kein zweiter Countdown');
  assert.doesNotMatch($('status').textContent, /automatisch noch einmal/);
  assert.equal($('retry').hidden, false, 'von Hand geht es weiter');
});

test('429: Abbrechen-Knopf und Ändern der Stadt stoppen den Countdown', dom, async () => {
  for (const stop of [w => w.document.querySelector('#retryWait button').click(), w => w.document.getElementById('city').dispatchEvent(new w.Event('input'))]) {
    const state = { busy: true };
    const w = boot({ fetch: net(state), beforeScripts: clock(state) });
    await search(w, 'Testhausen');
    stop(w);
    assert.equal(w.document.getElementById('retryWait').hidden, true);
    const calls = state.calls;
    state.skew = 61000;
    await tick(1200);
    assert.equal(state.calls, calls, 'keine neue Abfrage');
  }
});

test('Nach der Suche: Tab-Titel und ?c= nennen die Stadt; ein Fehlschlag lässt beides stehen', dom, async () => {
  const state = {};
  const w = boot({ fetch: net(state) });
  await search(w, 'Testhausen');
  assert.equal(w.document.title, 'Viertel in Testhausen – StayMatch');
  assert.equal(w.location.search, '?c=Testhausen');
  state.busy = true;
  w.localStorage.clear(); // sonst käme die Stadt aus dem Tageszwischenspeicher
  await search(w, 'Testhausen');
  assert.equal(w.location.search, '?c=Testhausen');
  w.document.querySelector('#retryWait button').click();
});
