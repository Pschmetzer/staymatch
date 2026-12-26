// Eigene Overpass-Funktion mit CDN-Cache (web/api/overpass.js) und der Client davor (overpassFetch mit proxy)
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const handler = require('../web/api/overpass.js');
require('../web/core.js');
require('../web/i18n.js');
const SM = require('../web/scoring.js') && globalThis.StayMatch;

const BBOX = '41.3200,2.0800,41.4700,2.2800';
const CSV = '@lat|@lon|place\n41.39|2.16|suburb\n';
const reply = (text, status = 200) => ({ ok: status < 300, status, text: async () => text });

async function call(url, f, { method = 'GET', headers = {} } = {}) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
  await handler({ method, url, headers }, res, f);
  return res;
}

test('bbox: nur vier Zahlen in Stadtgröße', () => {
  assert.deepEqual(handler.parseBbox(BBOX), [41.32, 2.08, 41.47, 2.28]);
  for (const bad of ['', '1,2,3', 'a,b,c,d', '41.47,2.08,41.32,2.28', '40,2,42,2.1', '41,2,41.1,4', '91,0,91.1,0.1', `${BBOX};node(1)`]) assert.equal(handler.parseBbox(bad), null, bad);
});

test('Antwort wird im CDN gehalten und gepackt, die Abfrage baut der Server selbst', async () => {
  let sent;
  const res = await call(`/api/overpass?bbox=${BBOX}&data=out;`, async (url, o) => { sent = o; return reply(CSV); }, { headers: { 'accept-encoding': 'gzip, br' } });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['Cache-Control'], /s-maxage=604800/);
  assert.equal(res.headers['Content-Encoding'], 'gzip');
  assert.equal(zlib.gunzipSync(res.body).toString(), CSV);
  assert.match(decodeURIComponent(sent.body), /^data=\[out:csv/);
  assert.match(sent.headers['User-Agent'], /StayMatch/);
});

test('Fehler und leere Antworten werden nicht gecacht', async () => {
  let n = 0;
  const res = await call(`/api/overpass?bbox=${BBOX}`, async () => (++n === 1 ? reply('busy', 429) : reply('@lat|@lon|place\n')));
  assert.equal(n, 2);
  assert.equal(res.statusCode, 502);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal((await call('/api/overpass?bbox=1,2', async () => reply(CSV))).statusCode, 400);
  assert.equal((await call(`/api/overpass?bbox=${BBOX}`, async () => reply(CSV), { method: 'POST' })).statusCode, 405);
});

test('Client: erst der eigene Cache, ohne ihn gleich die öffentlichen Server', async () => {
  const bbox = BBOX.split(',').map(Number), seen = [], notes = [];
  await SM.overpassFetch(bbox, null, i => notes.push(i), { proxy: '/api/overpass', stagger: 50, f: async (url, o) => { seen.push([url, o.method || 'GET']); return reply(CSV); } });
  assert.deepEqual(seen, [[`/api/overpass?bbox=${BBOX}`, 'GET']]);
  seen.length = 0;
  await SM.overpassFetch(bbox, null, i => notes.push(i), { proxy: '/api/overpass', stagger: 50, f: async (url) => { seen.push(url); return url.startsWith('/') ? reply('Not found', 404) : reply(CSV); } });
  assert.equal(seen.length, 2);
  assert.match(seen[1], /overpass-api\.de/);
  assert.deepEqual(notes, [], 'kein Hinweis „Server antwortet langsam“ für den ersten öffentlichen Server');
});

test('Client: die Fehlermeldung richtet sich nach den öffentlichen Servern', async () => {
  await assert.rejects(SM.overpassFetch(BBOX.split(',').map(Number), null, null, { proxy: '/api/overpass', stagger: 1, f: async (url) => { if (url.startsWith('/')) return reply('x', 404); throw new TypeError('fetch failed'); } }),
    e => e.kind === 'network');
});
