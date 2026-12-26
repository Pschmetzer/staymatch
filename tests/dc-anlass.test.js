// Anlass der Reise (IDEEN 809 bis 813): Rechnungen und Feld im Formular, ohne Netz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, search, until, web } = require('./helpers/app-dom');
const O = require('../web/app-anlass.js');
const C = require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;
const dom = { skip: !hasDom && 'jsdom fehlt' };
const read = f => fs.readFileSync(path.join(web, f), 'utf8');
const $ = (w, s) => w.document.querySelector(s);
const change = (w, node, value) => { node.value = value; node.dispatchEvent(new w.Event('change', { bubbles: true })); };
const people = w => JSON.parse(w.localStorage.getItem('sm_people'));

test('Erasmus: alle Reisenden werden Backpacker (Hochschul-Bonus), ESN-Link', () => {
  const out = O.applyTo('erasmus', [{ name: 'A', type: 'chill', type2: 'party', mix: 30, custom: { food: 1 } }], SM.cleanWeights);
  assert.deepEqual(out, [{ name: 'A', type: 'backpacker' }]);
  assert.equal(O.ofHash('#t=abc&anlass=erasmus&bis=2027-01-01'), 'erasmus');
  assert.equal(O.ofHash('#t=abc&a=gracia'), '');
});

test('Hochzeit: die Location zählt mehr als der Typ, ohne Anlass bleibt der Ankerpunkt bei 20 %', () => {
  const at = { lat: 48, lon: 11 };
  const make = lat => ({ lat, lon: 11, norm: Object.fromEntries(Object.keys(C.CATEGORIES).map(k => [k, 0])), counts: {}, nearest: {} });
  const far = make(48.05), near = make(48.001), ppl = [{ name: 'A', type: 'sights' }];
  SM.annotateAnchor([far, near], { ...at, ...O.anchorOpts('hochzeit') });
  assert.equal(SM.groupScore(near.norm, ppl).total, 70);
  assert.equal(SM.groupScore(far.norm, ppl).total, 0);
  SM.annotateAnchor([near], at);
  assert.equal(SM.groupScore(near.norm, ppl).total, 19);
});

test('Festival: eine Bahnstation im Viertel zählt, auch weiter weg', () => {
  assert.equal(O.linkNear(500, null), 1);
  assert.ok(O.linkNear(5000, 200) > O.linkNear(5000, 900));
  assert.deepEqual(O.anchorOpts('erasmus'), {});
});

test('Auswärtsfahrt: Kneipen und Bahn für alle; Vereins- und Abschlussfahrt setzen eigene Gewichte', () => {
  for (const [key, cat] of [['auswaerts', 'party'], ['abschluss', 'sights'], ['verein', 'food']]) {
    const [p] = O.applyTo(key, [{ name: 'A', type: 'chill' }], SM.cleanWeights);
    assert.ok(p.custom[cat] >= 0.8 && !(p.custom.clubs > 0), key);
  }
});

async function boot(o = {}) {
  const w = bootApp(o);
  w.eval(read('app-anlass.js'));
  return w;
}

test('Link ?anlass=erasmus stellt Typ und Budget pro Person ein', dom, async () => {
  const w = await boot({ url: 'http://localhost/app?anlass=erasmus' });
  assert.equal($(w, '#occasion').value, 'erasmus');
  assert.equal(people(w)[0].type, 'backpacker');
  assert.equal($(w, '#budgetMode').value, 'pp');
});

test('Location-Feld füllt den Ankerpunkt und bietet die Suche direkt drumherum', dom, async () => {
  const hit = [{ lat: '41.9', lon: '12.48', display_name: 'Villa Test, Roma', name: 'Villa Test', class: 'tourism', type: 'attraction', boundingbox: ['41.89', '41.91', '12.47', '12.49'] }];
  const rome = [{ lat: '41.89', lon: '12.49', display_name: 'Roma, Italia', name: 'Roma', class: 'boundary', type: 'administrative', addresstype: 'city', boundingbox: ['41.8', '42', '12.4', '12.6'] }];
  const w = await boot({ fetch: async u => (u.includes('nominatim') ? { ok: true, status: 200, json: async () => (u.includes('Villa') ? hit : rome) } : undefined) });
  change(w, $(w, '#occasion'), 'hochzeit');
  change(w, $(w, '#occasionPlace'), 'Villa Test');
  assert.equal($(w, '#anchor').value, 'Villa Test');
  await search(w, 'Rom');
  await until(() => $(w, '#occasionBox a'));
  assert.match($(w, '#occasionBox a').href, /airbnb\.[a-z.]+\/s\/Villa%20Test.*search_by_map=true/);
  assert.match($(w, '#occasionBox a').href, /ne_lat=41\.9/);
});
