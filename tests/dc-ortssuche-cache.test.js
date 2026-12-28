// Ortssuche (Nominatim) zwischenspeichern: web/city-cache.js, geoCache
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'city-cache.js'), 'utf8');
const URL_ = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=Rom';

function load() {
  const mem = () => {
    const m = new Map();
    const o = { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, map: m };
    return o;
  };
  const win = { localStorage: mem(), Response };
  new Function('window', 'localStorage', 'sessionStorage', src)(win, win.localStorage, mem());
  const calls = [];
  const server = (body, status = 200) => async url => { calls.push(url); return new Response(body, { status }); };
  return { win, calls, server };
}
const tick = () => new Promise(r => setTimeout(r, 10));
const HIT = JSON.stringify([{ lat: '41.9', lon: '12.5' }]);

test('zweite gleiche Anfrage kommt aus dem Speicher', async () => {
  const { win, calls, server } = load(), f = win.SMCache.geoCache(server(HIT));
  assert.deepEqual(await (await f(URL_)).json(), JSON.parse(HIT));
  await tick();
  const again = await f(URL_);
  assert.ok(again.ok);
  assert.deepEqual(await again.json(), JSON.parse(HIT));
  assert.equal(calls.length, 1);
});

test('Sprache im Header, andere Adressen und Fehler werden getrennt behandelt', async () => {
  const { win, calls, server } = load(), f = win.SMCache.geoCache(server(HIT));
  await f(URL_, { headers: { 'Accept-Language': 'de' } }); await tick();
  await f(URL_, { headers: { 'Accept-Language': 'en' } }); await tick();
  await f('https://overpass-api.de/api/interpreter'); await f('https://overpass-api.de/api/interpreter');
  assert.equal(calls.length, 4);
  for (const [body, status] of [['[]', 200], ['kaputt', 200], [HIT, 503]]) {
    const x = load(), g = x.win.SMCache.geoCache(x.server(body, status));
    await g(URL_); await tick(); await g(URL_);
    assert.equal(x.calls.length, 2, `${status} ${body}`);
  }
});

test('nach 30 Tagen wird neu gefragt, höchstens 40 Einträge, Löschen leert', async () => {
  const { win, calls, server } = load(), f = win.SMCache.geoCache(server(HIT));
  await f(URL_); await tick();
  const all = JSON.parse(win.localStorage.getItem('sm_geo'));
  for (const e of Object.values(all)) e.t -= 31 * 864e5;
  win.localStorage.setItem('sm_geo', JSON.stringify(all));
  await f(URL_); await tick();
  assert.equal(calls.length, 2);
  for (let i = 0; i < 45; i++) { await f(`${URL_}${i}`); await tick(); }
  assert.equal(Object.keys(JSON.parse(win.localStorage.getItem('sm_geo'))).length, 40);
  await win.SMCache.clear();
  assert.equal(win.localStorage.getItem('sm_geo'), null);
});

test('ein während der Anfrage gelöschter Speicher bleibt leer', async () => {
  const { win } = load();
  let answer;
  const f = win.SMCache.geoCache(() => new Promise(r => { answer = r; }));
  const p = f(URL_);
  await win.SMCache.clear();
  answer(new Response(HIT)); await p; await tick();
  assert.equal(win.localStorage.getItem('sm_geo'), null);
});
