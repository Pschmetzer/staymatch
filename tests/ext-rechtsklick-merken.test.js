// IDEEN 714: Rechtsklick-Menü „Mit StayMatch merken“ auf Airbnb-Links.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const EXT = path.join(__dirname, '..', 'extension');
const read = f => fs.readFileSync(path.join(EXT, f), 'utf8');

function boot({ data = {}, answer } = {}) {
  const made = [], badges = [], on = {};
  const ev = name => ({ addListener: f => (on[name] ||= []).push(f) });
  const chrome = {
    storage: { local: { get: async k => (k == null ? { ...data } : Object.fromEntries([].concat(k).filter(x => x in data).map(x => [x, data[x]]))), set: async v => Object.assign(data, v), remove: async () => {} }, onChanged: ev('changed') },
    action: { setBadgeText: async o => badges.push(o.text), setBadgeBackgroundColor: async () => {}, setTitle: async () => {} },
    contextMenus: { removeAll: async () => { made.length = 0; }, create: o => made.push(o), onClicked: ev('clicked') },
    tabs: { sendMessage: async (id, msg) => { if (!answer) throw new Error('kein Empfänger'); return answer(msg); }, create() {} },
    runtime: { id: 'x', onStartup: ev('startup'), onInstalled: ev('installed'), onMessage: ev('message'), onConnect: ev('connect') },
  };
  const ctx = vm.createContext({ chrome, console, URL, setTimeout: () => 0, clearTimeout, navigator: { language: 'de' } });
  ctx.self = ctx;
  ctx.importScripts = (...files) => files.forEach(f => vm.runInContext(read(f), ctx));
  vm.runInContext(read('background.js'), ctx);
  return { data, made, badges, on };
}
const tick = () => new Promise(r => setImmediate(r));
const click = async (b, linkUrl) => { await b.on.clicked[0]({ menuItemId: 'sm-remember', linkUrl }, { id: 1 }); };

test('Menü: nur auf Links zu Airbnb-Unterkünften, Text in der gewählten Sprache', async () => {
  const b = boot({ data: { settings: { lang: 'en' } } });
  for (const f of b.on.installed) f({});
  await tick(); await tick();
  assert.equal(b.made.length, 1);
  assert.equal(b.made[0].title, 'Save with StayMatch');
  assert.deepEqual([...b.made[0].contexts], ['link']);
  assert.ok(b.made[0].targetUrlPatterns.includes('https://*.airbnb.de/rooms/*'));
});

test('Klick ohne Content-Skript: Eintrag mit 👍, Adresse ohne Parameter, Haken am Symbol; Vorhandenes bleibt', async () => {
  const b = boot({ data: { 'l:123': { id: '123', title: 'Alt', stars: 1, vote: -1, visits: 2 } } });
  await click(b, 'https://www.airbnb.de/rooms/123?check_in=2027-01-01');
  assert.equal(b.data['l:123'].vote, 1);
  assert.equal(b.data['l:123'].title, 'Alt');
  assert.equal(b.data['l:123'].visits, 2);
  assert.equal(b.data['l:123'].stars, undefined);
  await click(b, 'https://airbnb.com/rooms/plus/77?x=1');
  assert.equal(b.data['l:77'].url, 'https://airbnb.com/rooms/77');
  assert.equal(b.data['l:77'].visits, 0);
  assert.ok(b.badges.includes('✓'));
});

test('Klick: speichert das Content-Skript selbst, schreibt der Hintergrund nichts; fremde Links zählen nicht', async () => {
  const asked = [];
  const b = boot({ answer: m => { asked.push(m); return { saved: true }; } });
  await click(b, 'https://www.airbnb.de/rooms/5');
  assert.deepEqual({ ...asked[0] }, { type: 'sm-remember', id: '5', url: 'https://www.airbnb.de/rooms/5' });
  assert.equal(b.data['l:5'], undefined);
  await click(b, 'https://airbnb.de.example.com/rooms/6');
  await click(b, 'https://www.airbnb.de/help/6');
  assert.equal(asked.length, 1);
});
