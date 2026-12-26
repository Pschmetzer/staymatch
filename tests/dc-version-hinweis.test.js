// IDEEN 390: wöchentliche Versionsprüfung der von Hand geladenen Erweiterung
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../extension/update.js');
const U = globalThis.StayMatchUpdate;

function setup({ manifest = { version: '0.5.0' }, store = {}, reply = { version: '0.6.0' }, offline = false } = {}) {
  const calls = [];
  globalThis.chrome = {
    runtime: { getManifest: () => manifest },
    storage: { local: { get: async keys => Object.fromEntries(keys.filter(k => k in store).map(k => [k, store[k]])), set: async o => Object.assign(store, o) } },
  };
  globalThis.fetch = async (url, opts) => { calls.push({ url, opts }); if (offline) throw new Error('offline'); return { ok: true, json: async () => reply }; };
  return { calls, store };
}

test('neuere Version wird gemeldet, Anfrage ohne Cookies und Referrer, höchstens wöchentlich', async () => {
  const { calls } = setup();
  assert.equal(await U.check(1000), '0.6.0');
  assert.equal(await U.check(1000 + U.WEEK - 1), '0.6.0');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://staymatch.pro/version.json');
  assert.equal(calls[0].opts.credentials, 'omit'); assert.equal(calls[0].opts.referrerPolicy, 'no-referrer');
  await U.check(1000 + U.WEEK);
  assert.equal(calls.length, 2);
});

test('Store-Installation und abgeschaltete Prüfung fragen nicht an', async () => {
  for (const o of [{ manifest: { version: '0.5.0', update_url: 'https://clients2.google.com/service/update2/crx' } }, { store: { settings: { updateCheck: false } } }]) {
    const { calls } = setup(o);
    assert.equal(await U.check(1000), null);
    assert.equal(calls.length, 0);
  }
});

test('gleiche, ältere oder kaputte Version und kein Netz: kein Hinweis, kein neuer Versuch bei jedem Öffnen', async () => {
  for (const reply of [{ version: '0.5.0' }, { version: '0.4.9' }, { version: '<b>9</b>' }, {}]) { setup({ reply }); assert.equal(await U.check(1000), null); }
  const { calls } = setup({ offline: true });
  assert.equal(await U.check(1000), null);
  assert.equal(await U.check(2000), null);
  assert.equal(calls.length, 1);
  assert.equal(U.newer('0.10.0', '0.9.9'), true);
});

test('web/version.json passt zum Manifest', () => {
  const v = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).version;
  assert.equal(v('web/version.json'), v('extension/manifest.json'));
});
