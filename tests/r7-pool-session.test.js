// R7-79: die Sammlung der Suchseiten liegt in storage.session, nicht auf der Platte.
const { test, after } = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const D = require('./helpers/dom.js');

const skip = D.JSDOM ? false : 'jsdom fehlt (npm install --prefix tests)';
after(() => D.closeAll());
const until = async fn => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 10)); } assert.fail('Zeitüberschreitung'); };

// storage.session wie in Chrome; denied = Content-Script ohne Freigabe (setAccessLevel)
function withSession(chrome, { denied = false, data = {} } = {}) {
  const guard = () => { if (denied) throw new Error('Access to storage is not allowed from this context.'); };
  chrome.storage.session = {
    data,
    get: async k => { guard(); return k in data ? { [k]: JSON.parse(JSON.stringify(data[k])) } : {}; },
    set: async o => { guard(); Object.assign(data, JSON.parse(JSON.stringify(o))); },
    remove: async k => { guard(); delete data[k]; },
  };
  return chrome;
}
const page = chrome => D.makePage({ body: D.DEFAULT.map(D.cardHtml).join(''), chrome });

test('R7-79: Sammlung landet in storage.session, ein alter Stand auf der Platte verschwindet', { skip }, async () => {
  const chrome = withSession(D.chromeMock({ pool: { key: 'alt', at: Date.now(), pages: ['0'], items: {} } }));
  page(chrome);
  await until(() => chrome.storage.session.data.pool && !chrome.data.pool);
  assert.ok(Object.keys(chrome.storage.session.data.pool.items).length);
});

test('R7-79: ohne Freigabe für storage.session bleibt es bei storage.local', { skip }, async () => {
  const chrome = withSession(D.chromeMock(), { denied: true });
  page(chrome);
  await until(() => chrome.data.pool);
  assert.ok(Object.keys(chrome.data.pool.items).length);
});

test('R7-79: der Service Worker gibt storage.session für Content-Scripts frei', () => {
  let level = null;
  const none = { addListener() {} };
  const chrome = {
    storage: { session: { setAccessLevel: async o => { level = o.accessLevel; } }, local: { get: async () => ({}), set: async () => {}, remove: async () => {} }, onChanged: none },
    runtime: { onStartup: none, onInstalled: none },
  };
  vm.runInNewContext(D.src('background.js'), { chrome, importScripts() {}, self: { StayMatchI18n: {} } });
  assert.equal(level, 'TRUSTED_AND_UNTRUSTED_CONTEXTS');
});

// Seiten der Erweiterung mit denselben Skripten wie im Browser (aus der HTML-Datei)
function extPage(html, chrome) {
  const src = require('node:fs').readFileSync(require('node:path').join(D.EXT, html), 'utf8');
  const dom = new D.JSDOM(src.replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: `chrome-extension://x/${html}` });
  const w = dom.window; w.chrome = chrome; D.track(w);
  for (const [, f] of src.matchAll(/<script src="([^"]+)"/g)) w.eval(D.src(f));
  return { w, $: id => w.document.getElementById(id) };
}
const collected = () => withSession(D.chromeMock(), { data: { pool: { key: 'k', at: Date.now(), pages: ['0'], items: {} } } });

test('R7-79: Optionen löschen die Sammlung aus storage.session erst nach der Bestätigung', { skip }, async () => {
  const chrome = collected(), { w, $ } = extPage('options.html', chrome);
  let ok = false;
  w.confirm = () => ok;
  $('wipeKind').value = 'zwischenspeicher';
  await $('wipe').onclick();
  assert.ok(chrome.storage.session.data.pool);
  ok = true;
  await $('wipe').onclick();
  assert.ok(!chrome.storage.session.data.pool);
});

test('R7-79: Popup löscht die Sammlung aus storage.session', { skip }, async () => {
  const chrome = collected(), { $ } = extPage('popup.html', chrome);
  await until(() => $('wipe').onclick);
  $('wipe').onclick();
  $('askChoice').value = 'zwischenspeicher';
  await $('askOk').onclick();
  assert.ok(!chrome.storage.session.data.pool);
});
