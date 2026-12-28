// Backlog 178 und 179: Panel per Popup wieder einblenden, Schlagwort-Chips.
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

test('Popup-Befehl „show“ baut ein geschlossenes Panel neu auf und klappt ein eingeklapptes auf', { skip }, async () => {
  const chrome = D.chromeMock();
  let onMessage;
  chrome.runtime.onMessage = { addListener: f => { onMessage = f; } };
  const { doc } = D.makePage({ chrome, url: 'https://www.airbnb.de/rooms/4242', body: '<h1>Loft</h1><script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>' });
  const box = () => D.shadow(doc, 'sm-room')?.querySelector('.box');
  assert.ok(await D.until(box));
  const show = () => { let answer; onMessage({ type: 'sm-command', command: 'show' }, { id: 'staymatch-test' }, a => { answer = a; }); return answer; };

  box().querySelector('[data-key="toggle"]').click();
  assert.ok(box().classList.contains('min'));
  assert.equal(show().shown, true);
  assert.ok(!box().classList.contains('min'), 'aufgeklappt');

  [...box().querySelectorAll('.head button')].at(-1).click(); // ✕
  assert.ok(await D.until(() => !box()));
  assert.equal(show().shown, true);
  assert.ok(await D.until(box), 'wieder da');
});

test('Popup-Knopf meldet, ob das Panel eingeblendet wurde', { skip }, async () => {
  const fs = require('node:fs'), path = require('node:path');
  for (const [answer, expect] of [[{ shown: true }, /eingeblendet/], [undefined, /kein Panel/]]) {
    const html = fs.readFileSync(path.join(D.EXT, 'popup.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
    const w = new D.JSDOM(html, { runScripts: 'outside-only', url: 'chrome-extension://x/popup.html' }).window;
    D.track(w);
    const sent = [];
    w.chrome = D.chromeMock();
    w.chrome.runtime.sendMessage = async m => { sent.push(m); return answer; };
    for (const f of ['core.js', 'rank.js', 'import.js', 'popup.js']) w.eval(D.src(f));
    w.document.getElementById('showPanel').click();
    assert.ok(await D.until(() => expect.test(w.document.getElementById('showPanelInfo').textContent)));
    assert.equal(sent[0].type, 'sm-show');
  }
});

test('Backlog 179: Schlagworte „Balkon“, „Pool“, „zu weit weg“ mit einem Klick', { skip }, async () => {
  const chrome = D.chromeMock();
  const { doc } = D.makePage({ chrome, url: 'https://www.airbnb.de/rooms/4242', body: '<h1>Loft</h1><script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>' });
  const chips = () => [...(D.shadow(doc, 'sm-room')?.querySelectorAll('[aria-label="Etiketten"] button') || [])];
  assert.ok(await D.until(() => chips().length));
  for (const name of ['Balkon', 'Pool', 'zu weit weg']) assert.ok(chips().some(b => b.textContent.includes(name)), name);
  chips().find(b => b.textContent.includes('zu weit weg')).click();
  assert.ok(await D.until(() => chrome.data['l:4242']?.tags?.includes('zu weit weg')));
});

test('Service Worker reicht „einblenden“ an den aktiven Tab weiter; fremde Absender nicht', async () => {
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const listeners = [], sent = [], noop = () => {}, hook = { addListener: noop };
  const self = { StayMatchI18n: { setLang: noop, t: k => k } };
  const chrome = {
    runtime: { id: 'sm', onMessage: { addListener: f => listeners.push(f) }, onStartup: hook, onInstalled: hook },
    storage: { local: { get: async () => ({}) }, onChanged: hook },
    tabs: { query: async () => [{ id: 7 }], sendMessage: async (...a) => { sent.push(a); return { shown: true }; } },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'extension', 'background.js'), 'utf8'), { self, chrome, importScripts: noop });
  const ask = sender => new Promise(res => { if (!listeners.map(f => f({ type: 'sm-show' }, sender, res)).includes(true)) res(null); });
  assert.equal(await ask({ id: 'fremd' }), null);
  assert.equal((await ask({ id: 'sm' })).shown, true);
  assert.equal(sent[0][0], 7);
  assert.equal(sent[0][1].command, 'show');
});
