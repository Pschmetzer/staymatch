// A8: Einstellungen optional über chrome.storage.sync abgleichen.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
require('../extension/sync.js');
const S = globalThis.StayMatchSync;

function setup(settings, remote) {
  const chrome = D.chromeMock({ settings });
  const cloud = remote ? { prefs: remote } : {};
  chrome.storage.sync = {
    get: async k => (k in cloud ? { [k]: cloud[k] } : {}),
    set: async o => Object.assign(cloud, JSON.parse(JSON.stringify(o))),
    remove: async k => { delete cloud[k]; },
  };
  const sync = S.create(chrome);
  const change = (oldValue, newValue) => { chrome.data.settings = newValue; return sync.onChanged({ settings: { oldValue, newValue } }, 'local'); };
  return { chrome, cloud, sync, change };
}

test('Abgleich nimmt nur erlaubte Anzeige-Einstellungen', () => {
  assert.deepEqual(S.pick({ lang: 'en', theme: 'pink', badge: false, panelPos: { x: 1, y: 1 }, remind: true, retentionMonths: 6, sync: true, share: { noPrices: true } }),
    { lang: 'en', badge: false, share: { noPrices: true } });
});

test('ohne Einschalten geht nichts ins Konto', async () => {
  const { cloud, sync, change } = setup({ theme: 'dark' });
  await change({ theme: 'dark' }, { theme: 'light' });
  await sync.reconcile();
  assert.deepEqual(cloud, {});
});

test('Einschalten: leeres Konto bekommt den hiesigen Stand, Ausschalten löscht ihn wieder', async () => {
  const { cloud, change } = setup({ theme: 'dark', retentionMonths: 6 });
  await change({ theme: 'dark' }, { theme: 'dark', retentionMonths: 6, sync: true });
  assert.deepEqual(cloud.prefs, { theme: 'dark' });
  await change({ theme: 'dark', sync: true }, { theme: 'light', sync: true });
  assert.deepEqual(cloud.prefs, { theme: 'light' });
  await change({ theme: 'light', sync: true }, { theme: 'light' });
  assert.deepEqual(cloud, {});
});

test('Einschalten: der Stand im Konto gewinnt, Privates bleibt, Standardwerte entfernen den Schlüssel', async () => {
  const local = { theme: 'dark', panelSide: 'left', panelPos: { x: 3, y: 3 }, retentionMonths: 6 };
  const { chrome, change } = setup(local, { lang: 'en', retentionMonths: 12 });
  await change(local, { ...local, sync: true });
  assert.deepEqual(chrome.data.settings, { lang: 'en', retentionMonths: 6, sync: true });
});

test('Änderung von einem anderen Gerät kommt an, unbeteiligte Schlüssel laden nichts hoch', async () => {
  const { chrome, cloud, sync, change } = setup({ theme: 'dark', sync: true }, { theme: 'light' });
  await change({ theme: 'dark', sync: true }, { theme: 'dark', sync: true, lastBackup: 5 });
  assert.deepEqual(cloud.prefs, { theme: 'light' }, 'alter Stand überschreibt das Konto nicht');
  await sync.onChanged({ prefs: { newValue: cloud.prefs } }, 'sync');
  assert.equal(chrome.data.settings.theme, 'light');
  assert.equal(chrome.data.settings.lastBackup, 5);
});
