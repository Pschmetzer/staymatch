// R6-290: während des Live-Ladens aus OpenStreetMap bleibt der Bildschirm an.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, until, tick, search, hasDom } = require('./helpers/app-dom');

const place = [{ lat: '41.38', lon: '2.17', display_name: 'Testort, Land', name: 'Testort', boundingbox: ['41.35', '41.41', '2.14', '2.2'], class: 'place', type: 'city', importance: 0.8 }];

// Ortssuche antwortet sofort, die Ortsabfrage hängt, bis der Test sie beendet
function setup({ wakeLock = true } = {}) {
  const log = { requests: 0, releases: 0 };
  let fail;
  const overpass = new Promise((_, reject) => { fail = reject; });
  overpass.catch(() => {});
  const w = bootApp({
    fetch: async url => {
      if (url.includes('nominatim')) return { ok: true, status: 200, json: async () => place };
      if (url.includes('interpreter')) return overpass;
      return undefined;
    },
    beforeScripts: w => {
      if (wakeLock) Object.defineProperty(w.navigator, 'wakeLock', { value: { request: async type => { assert.equal(type, 'screen'); log.requests++; return { release: async () => { log.releases++; } }; } } });
    },
  });
  return { w, log, fail: () => fail(new TypeError('Failed to fetch')) };
}
const submit = (w, city) => { w.document.getElementById('city').value = city; w.document.getElementById('f').dispatchEvent(new w.Event('submit', { cancelable: true })); };

test('Wake Lock: an beim Live-Laden, neu nach Tab-Wechsel, frei am Ende', { skip: !hasDom }, async () => {
  const { w, log, fail } = setup();
  submit(w, 'Testort');
  await until(() => log.requests === 1);
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  await until(() => log.requests === 2);
  fail();
  await until(() => !w.document.getElementById('go').disabled);
  await tick(5);
  assert.ok(log.releases >= 1);
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  await tick(5);
  assert.equal(log.requests, 2, 'nach der Suche wird nichts mehr angefordert');
  w.close();
});

test('Wake Lock: vorgeladene Stadt fordert nichts an', { skip: !hasDom }, async () => {
  const { w, log } = setup();
  await search(w, 'Barcelona');
  assert.equal(log.requests, 0);
  w.close();
});

test('Wake Lock: ohne Unterstützung läuft die Suche wie bisher', { skip: !hasDom }, async () => {
  const { w, fail } = setup({ wakeLock: false });
  submit(w, 'Testort');
  await tick(50);
  fail();
  await until(() => !w.document.getElementById('go').disabled);
  assert.deepEqual(w.errors, []);
  w.close();
});
