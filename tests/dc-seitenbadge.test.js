// Backlog IDEEN 406: Zahl am Symbol = gute Treffer auf der offenen Suchseite (je Tab).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());
const EXT = path.join(__dirname, '..', 'extension');

function worker(store) {
  const calls = []; let onMessage;
  const chrome = {
    storage: { local: { get: async () => store }, onChanged: { addListener() {} } },
    runtime: { id: 'sm', onMessage: { addListener: f => { onMessage = f; } }, onStartup: { addListener() {} }, onInstalled: { addListener() {} } },
    action: { setBadgeText: async o => calls.push(o), setBadgeBackgroundColor: async () => {}, setTitle: async () => {} },
  };
  const ctx = vm.createContext({ chrome, importScripts: (...names) => names.forEach(n => vm.runInContext(fs.readFileSync(path.join(EXT, n), 'utf8'), ctx)) });
  ctx.self = ctx;
  vm.runInContext(fs.readFileSync(path.join(EXT, 'background.js'), 'utf8'), ctx);
  const send = async (msg, sender = { id: 'sm', tab: { id: 7 } }) => { calls.length = 0; onMessage(msg, sender, () => {}); await new Promise(r => setTimeout(r, 20)); return calls.filter(c => c.tabId != null).map(c => ({ ...c })); };
  return { send };
}

test('Service Worker: Zahl nur für den Tab, 0 bleibt sichtbar, null und ungültige Werte nehmen sie weg', async () => {
  const { send } = worker({ settings: {} });
  assert.deepEqual(await send({ type: 'sm-good', n: 4 }), [{ tabId: 7, text: '4' }]);
  assert.deepEqual(await send({ type: 'sm-good', n: 0 }), [{ tabId: 7, text: '0' }]);
  assert.deepEqual(await send({ type: 'sm-good', n: null }), [{ tabId: 7, text: null }]);
  assert.deepEqual(await send({ type: 'sm-good', n: '<b>' }), [{ tabId: 7, text: null }]);
  assert.deepEqual(await send({ type: 'sm-good', n: 3 }, { id: 'fremd', tab: { id: 7 } }), [], 'fremde Absender');
  assert.deepEqual(await worker({ settings: { badge: false } }).send({ type: 'sm-good', n: 3 }), [{ tabId: 7, text: null }], 'abgeschaltet');
});

test('Suchseite meldet die Zahl der guten Treffer', { skip }, async () => {
  const sent = [];
  const chrome = D.chromeMock({});
  chrome.runtime.sendMessage = async m => { sent.push(m); };
  const p = D.makePage({ body: D.searchBody(), chrome });
  assert.ok(await D.until(() => sent.some(m => m.type === 'sm-good')));
  const n = sent.filter(m => m.type === 'sm-good').at(-1).n;
  const green = [...p.doc.querySelectorAll('[data-staymatch-badge]')].filter(b => b.dataset.level === 'good').length; // Farbe je Stufe: badge.css (IDEEN 541)
  assert.ok(Number.isInteger(n) && n <= green, `${n} <= ${green}`);
});
