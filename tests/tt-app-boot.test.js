// /app unter der echten Trusted-Types-Policy: jsdom kennt sie nicht, deshalb läuft hier jede HTML-Zeichenkette
// (auch Leaflets divIcon und Tooltips) durch tt.js. Ändert die Policy etwas, ging im Browser Markup als Text raus.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, tick, search, hasDom, web } = require('./helpers/app-dom.js');
const { html } = require('../web/tt.js');

const read = f => fs.readFileSync(path.join(web, f), 'utf8');
// Dieselben Skripte in derselben Reihenfolge wie app.html; bootApp lädt core, i18n, scoring und app selbst
const REST = [...read('app.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1])
  .filter(f => !/^(tt|theme-app|app-boot|core|i18n|scoring|app)\.js$/.test(f));

function enforce(w, blocked) {
  const check = s => { const out = html(s); if (out !== String(s)) blocked.push(String(s).slice(0, 200)); return out; };
  for (const prop of ['innerHTML', 'outerHTML']) {
    const d = Object.getOwnPropertyDescriptor(w.Element.prototype, prop);
    Object.defineProperty(w.Element.prototype, prop, { ...d, set(s) { d.set.call(this, check(s)); } });
  }
  const insert = w.Element.prototype.insertAdjacentHTML;
  w.Element.prototype.insertAdjacentHTML = function (pos, s) { insert.call(this, pos, check(s)); };
}

test('App mit allen Skripten: die Policy lässt jedes eingesetzte Markup unverändert, keine <style>-Elemente', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  const blocked = [];
  const hotels = { elements: [5, 3].map((stars, i) => ({ lat: 48.2 + i / 100, lon: 16.37, tags: { name: 'H', stars: String(stars) } })) };
  const w = bootApp({
    beforeScripts: w => {
      enforce(w, blocked);
      w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, p) => p in t ? t[p] : () => {} }); // Leaflet zeichnet Punkte auf Canvas
      w.eval(read('theme-app.js'));
      w.eval(read('vendor/leaflet/leaflet.js'));
    },
    fetch: async u => /interpreter/.test(u) ? { ok: true, status: 200, json: async () => hotels } : undefined,
  });
  for (const f of REST) w.eval(read(f) + `\n//# sourceURL=${f}`);
  const $ = id => w.document.getElementById(id);
  for (const id of ['hotelsOn', 'compactOn', 'keysOn']) assert.ok($(id), id);

  await search(w, 'Wien');
  $('addPerson').click(); // zweite Person: Fairness-Streifen, Gegenspieler, Vergleich
  await search(w, 'Wien');
  await until(() => w.document.querySelector('.leaflet-marker-pane .numpin'));
  for (const id of ['hotelsOn', 'compactOn', 'heatOn']) $(id).click();
  await until(() => /^2 Hotels/.test($('hotelOut').textContent));
  await tick(50);
  // Alles Aufklappbare und alle Knöpfe in Ergebnissen und Zusatzbereichen einmal auslösen
  for (const d of w.document.querySelectorAll('details')) { d.open = true; d.dispatchEvent(new w.Event('toggle')); }
  for (const sel of ['#people button', '#results button']) {
    for (const b of [...w.document.querySelectorAll(sel)].slice(0, 12)) if (b.isConnected) { b.click(); await tick(5); }
  }
  await tick(300);

  assert.deepEqual(blocked, []);
  assert.equal(w.document.querySelectorAll('style').length, 0, 'style-src \'self\' blockiert <style>');
  assert.deepEqual(w.errors, []);
  w.close();
});
