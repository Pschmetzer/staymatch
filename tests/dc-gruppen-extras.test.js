// Extras für die Gruppe (I-787 bis I-808): Rechnungen und Panels, ohne Netz (Städtedaten aus web/).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, search, until, web } = require('./helpers/app-dom');
const X = require('../web/app-reise.js');
const P = require('../web/plan.js');
const dom = { skip: !hasDom && 'jsdom fehlt' };
const read = f => fs.readFileSync(path.join(web, f), 'utf8');
const twins = JSON.parse(read('twins.json')).cities;

async function boot(o = {}) {
  const w = bootApp({ ...o, fetch: async u => (u.endsWith('twins.json') ? { ok: true, json: async () => JSON.parse(read('twins.json')) } : undefined) });
  for (const f of ['plan.js', 'gruppe.js', 'app-reise.js']) w.eval(read(f));
  return w;
}
const $ = (w, s) => w.document.querySelector(s);
const change = (w, node, value) => { node.value = value; node.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('Zwilling: dasselbe Profil findet sich selbst, weit Entferntes gilt nicht als ähnlich', () => {
  const [name, ...v] = twins.berlin.areas.find(a => a[1] > 3 && a[2] > 20);
  const counts = Object.fromEntries(P.TWIN_CATS.map((k, i) => [k, v[i]]));
  const hit = X.twinOf(counts, 800, twins.berlin, twins);
  assert.equal(hit.d, 0);
  assert.deepEqual(hit.there, twins.berlin.areas.find(a => a[0] === hit.name).slice(1), name);
  assert.deepEqual(X.profileAt({ food: 40 }, 1600)[1], 10); // doppelter Umkreis = vierfache Fläche
  assert.equal(X.twinOf({ party: 9e6 }, 800, twins.berlin, twins), null);
});

test('Zwilling: nach der Wahl der eigenen Stadt steht der Vergleich auf den Karten', dom, async () => {
  const w = await boot();
  await search(w, 'Rom');
  assert.equal($(w, '.xtwin'), null);
  $(w, '#xTwin select').dispatchEvent(new w.Event('focus'));
  await until(() => $(w, '#xTwin select').options.length > 10);
  change(w, $(w, '#xTwin select'), 'berlin');
  await until(() => $(w, '.xtwin'));
  assert.match($(w, '.xtwin').textContent, /Berlin/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_home')), 'berlin');
});
