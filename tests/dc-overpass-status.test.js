// Overpass /api/status: Wartezeit vor der Abfrage schätzen
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, until, hasDom } = require('./helpers/app-dom.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const head = 'Connected as: 1\nCurrent time: 2026-01-01T12:00:00Z\nRate limit: 2\n';
const busy = head + 'Slot available after: 2026-01-01T12:01:10Z, in 70 seconds.\nSlot available after: 2026-01-01T12:00:40Z, in 40 seconds.\n';

test('Status: frei, belegt (kürzeste Wartezeit), unbekannt', () => {
  assert.equal(SM.parseOverpassStatus(head + '2 slots available now.\n'), 0);
  assert.equal(SM.parseOverpassStatus(busy), 40);
  assert.equal(SM.parseOverpassStatus(busy + '1 slots available now.'), 0);
  assert.equal(SM.parseOverpassStatus('<html>Fehler</html>'), null);
});

test('Status: Netzfehler und Fehlerstatus heißen unbekannt', async () => {
  assert.equal(await SM.overpassWait(null, { f: async () => { throw new TypeError('x'); } }), null);
  assert.equal(await SM.overpassWait(null, { f: async () => ({ ok: false, text: async () => busy }) }), null);
  const urls = [];
  assert.equal(await SM.overpassWait(null, { f: async u => { urls.push(u); return { ok: true, text: async () => busy }; } }), 40);
  assert.deepEqual(urls, ['https://overpass-api.de/api/status']);
});

test('App: belegter Server steht in der Ladeanzeige', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  const w = bootApp({ fetch: async u => {
    if (u.includes('nominatim')) return { ok: true, status: 200, json: async () => [{ lat: '49.0', lon: '8.4', boundingbox: ['48.9', '49.1', '8.3', '8.5'], display_name: 'Musterstadt, Deutschland', addresstype: 'city', type: 'city', class: 'place', importance: 0.7 }] };
    if (u.endsWith('/api/status')) return { ok: true, status: 200, text: async () => busy };
    if (u.includes('interpreter')) return new Promise(() => {});
  } });
  const $ = id => w.document.getElementById(id);
  $('city').value = 'Musterstadt';
  $('f').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await until(() => $('ldNote').textContent);
  assert.match($('ldNote').textContent, /etwa 40 s frei/);
  w.close();
});
