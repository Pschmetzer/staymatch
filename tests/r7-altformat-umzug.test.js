// R7-80: der Umzug vom alten Format läuft im Service Worker, nicht erst im Popup.
const { test } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const D = require('./helpers/dom.js');

function worker(data) {
  const on = {}, event = name => ({ addListener: f => { on[name] = f; } });
  const chrome = D.chromeMock(data);
  chrome.runtime = { onStartup: event('startup'), onInstalled: event('installed') };
  vm.runInNewContext(D.src('background.js'), { chrome, importScripts() {}, self: { StayMatchI18n: {}, StayMatchRetention: { expiredKeys: () => [] } } });
  return { data: chrome.data, on };
}
const settle = () => new Promise(r => setTimeout(r, 20));

for (const event of ['installed', 'startup']) {
  test(`R7-80: alte „listings“ ziehen bei ${event} um, neuere Einträge gewinnen`, async () => {
    const { data, on } = worker({ listings: { 1: { vote: 1, title: 'Alt' }, 2: { vote: -1 } }, 'l:2': { id: '2', vote: 1 } });
    on[event]();
    await settle();
    assert.equal(data.listings, undefined);
    assert.deepEqual(JSON.parse(JSON.stringify([data['l:1'], data['l:2']])), [{ vote: 1, title: 'Alt', id: '1' }, { vote: 1, id: '2' }]);
  });
}
