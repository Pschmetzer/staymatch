// Tab-Titel, Benachrichtigung und Scrollen nach der Suche (web/app-suche.js, IDEEN 666, 668, 669).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch {}
const skip = !JSDOM && 'jsdom fehlt';
const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'app-suche.js'), 'utf8');

function page({ hidden = true, permission = 'granted', stored = '1' } = {}) {
  const dom = new JSDOM('<title>Viertel in Rom</title><nav class="top"></nav><button id="go"></button><p id="status">Top 8</p><div id="loader"><div class="ldbody"></div></div>', { runScripts: 'outside-only', url: 'https://staymatch.pro/app' });
  const w = dom.window, sent = [];
  w.StayMatchI18n = { t: s => s };
  w.matchMedia = () => ({ matches: false });
  Object.defineProperty(w.document, 'hidden', { get: () => hidden });
  w.Notification = class { static permission = permission; static async requestPermission() { return permission; } constructor(title, o) { sent.push([title, o.body]); } };
  if (stored) w.localStorage.setItem('sm_notify', stored);
  let now = 1; w.Date.now = () => now;
  w.eval(src);
  const tick = () => new Promise(r => setTimeout(r));
  const search = async (ms, { render = true } = {}) => {
    w.dispatchEvent(new w.Event('staymatch:run'));
    w.document.getElementById('go').disabled = true; await tick();
    now += ms; if (render) w.dispatchEvent(new w.Event('staymatch:render'));
    w.document.getElementById('go').disabled = false; await tick();
  };
  return { w, sent, search, show: () => { hidden = false; w.document.dispatchEvent(new w.Event('visibilitychange')); } };
}

test('Hintergrund-Tab: Titel meldet das Ergebnis und kommt beim Zurückkehren zurück', { skip }, async () => {
  const p = page(); await p.search(2000);
  assert.equal(p.w.document.title, '✓ Ergebnis da · Viertel in Rom');
  assert.deepEqual(p.sent, []); // kurze Suche: keine Benachrichtigung
  p.show();
  assert.equal(p.w.document.title, 'Viertel in Rom');
});

test('lange Suche im Hintergrund: Benachrichtigung nur mit Häkchen und Erlaubnis', { skip }, async () => {
  const on = page(); await on.search(15000);
  assert.deepEqual(on.sent, [['✓ Ergebnis da', 'Top 8']]);
  for (const o of [{ stored: null }, { permission: 'denied' }, { hidden: false }]) {
    const p = page(o); await p.search(15000); assert.deepEqual(p.sent, [], JSON.stringify(o));
  }
});

test('ohne neue Wertung (Fehler, Abbruch) bleibt alles, wie es ist', { skip }, async () => {
  const p = page(); await p.search(15000, { render: false });
  assert.equal(p.w.document.title, 'Viertel in Rom'); assert.deepEqual(p.sent, []);
});

test('Häkchen: blockiert der Browser, bleibt es aus und sagt warum', { skip }, async () => {
  const p = page({ permission: 'denied', stored: null });
  const box = p.w.document.getElementById('notify');
  box.checked = true; await box.onchange();
  assert.equal(box.checked, false);
  assert.match(p.w.document.getElementById('notifyMsg').textContent, /blockiert/);
  assert.equal(p.w.localStorage.getItem('sm_notify'), null);
});
