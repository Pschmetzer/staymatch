// Nr. 192: Preisalarm für gemerkte Unterkünfte.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

const visit = (old, price) => D.makePage({
  url: 'https://www.airbnb.de/rooms/111?check_in=2026-05-01&check_out=2026-05-05&adults=2',
  head: '<meta property="og:title" content="Loft">',
  body: `<div data-section-id="BOOK_IT_SIDEBAR">${price} € Nacht</div>`,
  chrome: D.chromeMock({ 'l:111': old }),
  test: { roomDelay: 0, debounce: 10, roomRetry: 1e6 },
});
const liked = (p, extra = {}) => ({ id: '111', title: 'Loft', vote: 1, visits: 1, lastSeen: 1, schema: 2, priceHistory: [{ t: 1, p, c: '€', ci: '2026-05-01', n: 4 }], ...extra });

test('günstiger beim nächsten Öffnen: Senkung wird gespeichert und im Panel genannt', { skip }, async () => {
  const { w, chrome } = visit(liked(150), 120);
  await D.until(() => chrome.data['l:111'].priceDrop);
  const d = chrome.data['l:111'].priceDrop;
  assert.deepEqual([d.from, d.to], [150, 120]);
  assert.ok(await D.until(() => /Günstiger geworden/.test(w.__STAYMATCH_TEST__.shadow('sm-room')?.textContent || '')));
});

test('teurer: alte Meldung verschwindet; nicht gemerkt: keine Meldung', { skip }, async () => {
  const up = visit(liked(100, { priceDrop: { from: 130, to: 100, t: 1 } }), 120);
  await D.until(() => up.chrome.data['l:111'].lastSeen > 1);
  assert.equal(up.chrome.data['l:111'].priceDrop, null);
  const no = visit(liked(150, { vote: 0 }), 120);
  await D.until(() => no.chrome.data['l:111'].lastSeen > 1);
  assert.equal(no.chrome.data['l:111'].priceDrop, undefined);
});

test('Hintergrund meldet nur mit Opt-in und Berechtigung, einmal je Senkung', async () => {
  const fs = require('node:fs'), vm = require('node:vm');
  const run = async (settings, granted, change) => {
    const made = [], listeners = [];
    const chrome = { storage: { local: { get: async () => ({ settings }), set: async () => {}, remove: async () => {} }, onChanged: { addListener: f => listeners.push(f) } },
      permissions: { contains: async () => granted }, notifications: { create: async (id, o) => made.push([id, o.message]) },
      action: {}, runtime: { onStartup: { addListener() {} }, onInstalled: { addListener() {} } } };
    const ctx = vm.createContext({ chrome, console, setTimeout, clearTimeout, URL, Intl });
    ctx.self = ctx.globalThis = ctx;
    ctx.importScripts = (...fs_) => fs_.forEach(f => vm.runInContext(D.src(f === 'core.js' ? 'core.js' : f), ctx));
    vm.runInContext(fs.readFileSync(D.EXT + '/background.js', 'utf8'), ctx);
    listeners.forEach(f => f(change, 'local'));
    await D.sleep(30);
    return made;
  };
  const l = { id: '111', title: 'Loft', vote: 1, priceDrop: { from: 150, to: 120, c: '€', t: Date.now() } };
  const made = await run({ priceAlert: true }, true, { 'l:111': { newValue: l, oldValue: { ...l, priceDrop: undefined } } });
  assert.equal(made.length, 1);
  assert.equal(made[0][0], 'sm-price-111');
  assert.match(made[0][1], /120.*150/);
  assert.equal((await run({ priceAlert: true }, true, { 'l:111': { newValue: l } })).length, 0, 'Import oder Rückgängig');
  const alt = { ...l, priceDrop: { ...l.priceDrop, t: 5 } };
  assert.equal((await run({ priceAlert: true }, true, { 'l:111': { newValue: alt, oldValue: l } })).length, 0, 'alte Senkung');
  assert.equal((await run({}, true, { 'l:111': { newValue: l } })).length, 0, 'ohne Opt-in');
  assert.equal((await run({ priceAlert: true }, false, { 'l:111': { newValue: l } })).length, 0, 'ohne Berechtigung');
  assert.equal((await run({ priceAlert: true }, true, { 'l:111': { newValue: l, oldValue: l } })).length, 0, 'schon gemeldet');
});
