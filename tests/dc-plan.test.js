// Reiseplanung im Viertel-Finder (IDEEN 817–825): Rechnung aus plan.js und Anzeige aus app-plan.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, hasDom, web } = require('./helpers/app-dom');
const P = require('../web/plan.js');
const dom = { skip: !hasDom && 'jsdom fehlt' };

// App mit Ergebnissen für Lissabon; overpass(query) beantwortet die Abfragen der Reiseplanung
async function boot(overpass, storage = {}) {
  const w = bootApp({ storage, fetch: async (u, o) => (/interpreter/.test(u) && overpass ? { ok: true, status: 200, text: async () => overpass(decodeURIComponent(o.body.slice(5))) } : undefined) });
  for (const f of ['plan.js', 'app-plan.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  await search(w, 'Lissabon');
  return w;
}
const at = (a, n, extra = '') => Array.from({ length: n }, (_, i) => `${a.lat + i * 1e-5}\t${a.lon}${extra}`);

test('817: nur Viertel, die stärker wachsen als die Stadt', () => {
  const a = { name: 'A', lat: 38.7, lon: -9.1 }, b = { name: 'B', lat: 38.75, lon: -9.2 };
  const pts = (x, n) => P.parsePoints(at(x, n).join('\n'));
  const res = P.risingAreas([a, b], [...pts(a, 2), ...pts(b, 20)], [...pts(a, 12), ...pts(b, 22)], 800);
  assert.deepEqual(res.map(x => [x.area.name, x.before, x.after]), [['A', 2, 12]]);
  assert.deepEqual(P.risingAreas([a], [], pts(a, 5), 800), []);
  assert.match(P.risingQuery([1, 2, 3, 4], P.yearsAgo(2, new Date('2026-12-26T10:00:00Z'))), /\[date:"2024-12-26T00:00:00Z"\]/);
});

test('817: Knopf nennt das Viertel und sagt, wenn es keine Historie gibt', dom, async () => {
  let area;
  const history = true;
  const rest = at({ lat: 0, lon: 0.5 }, 40); // Rest der Stadt wächst nicht
  const w = await boot(q => [...at(area, q.includes('[date:') && history ? 1 : 9), ...rest].join('\n'));
  area = w.SMApp.view().okAreas[0];
  const $ = id => w.document.getElementById(id);
  assert.equal($('planBox').hidden, false);
  $('riseBtn').click();
  await until(() => !$('riseBtn').disabled);
  assert.match($('riseOut').textContent, new RegExp(area.name));
  assert.match($('riseOut').textContent, /1 → 9/);
  assert.deepEqual(w.errors, []);
});

test('818: nur günstigere Städte, die ähnlichste zuerst', () => {
  const v = (name, party, food) => [name, party, food, 5, 5, 5, 1, 3];
  const data = { teuer: { name: 'Teuer', price: 0.8, areas: [v('X', 40, 60)] }, ruhig: { name: 'Ruhig', price: 0.3, areas: [v('Y', 1, 5)] }, nah: { name: 'Nah', price: 0.5, areas: [v('Z1', 0, 0), v('Z2', 38, 55)] } };
  const res = P.twinCities([P.profileOf({ party: 40, food: 60, chill: 5, sights: 5, shop: 5, arts: 1, transit: 3 })], 0.7, data, 'hier');
  assert.deepEqual(res.map(x => [x.key, x.area]), [['nah', 'Z2'], ['ruhig', 'Y']]);
});

test('818: twins.json passt zu den Städtedaten', () => {
  require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-twins.mjs'), '--check'], { stdio: 'pipe' });
});

test('818: Knopf nennt günstigere Städte', dom, async () => {
  const w = await boot(null), $ = id => w.document.getElementById(id);
  const local = w.fetch;
  w.fetch = async u => (u === '/twins.json' ? { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(web, 'twins.json'), 'utf8')) } : local(u));
  $('twinBtn').click();
  await until(() => $('twinOut').textContent);
  assert.match($('twinOut').textContent, /günstiger: .+\(z\. B\. /);
  assert.doesNotMatch($('twinOut').textContent, /Lissabon/);
  assert.deepEqual(w.errors, []);
});

test('819: ähnlichstes Viertel zu einem gemochten aus einer anderen Stadt', () => {
  const area = (name, party, chill) => ({ name, norm: { party, chill } });
  const gracia = { q: 'barcelona', key: 'gracia', city: 'Barcelona', name: 'Gràcia', v: P.likeOf(area('g', 0.4, 0.8)) };
  const res = P.likedMatches([gracia], 'lissabon', [area('Bairro Alto', 1, 0.1), area('Príncipe Real', 0.45, 0.7)]);
  assert.deepEqual(res.map(m => m.area.name), ['Príncipe Real']);
  assert.deepEqual(P.likedMatches([gracia], 'barcelona', [area('x', 0.4, 0.8)]), []);
});

test('819: Herz merkt das Profil, die nächste Stadt nennt das passende Viertel', dom, async () => {
  const w = await boot(null), $ = id => w.document.getElementById(id), liked = () => JSON.parse(w.localStorage.getItem('sm_liked') || '[]');
  $('results').querySelector('button[data-fav]').click();
  assert.equal(liked().length, 1);
  const name = liked()[0].name;
  $('results').querySelector('button[data-fav]').click();
  assert.equal(liked().length, 0, 'Herz weg, Profil weg');
  $('results').querySelector('button[data-fav]').click();
  await search(w, 'Wien');
  await until(() => $('likeOut').textContent);
  assert.match($('likeOut').textContent, new RegExp(`${name} \\(Lissabon\\) gefallen, in Wien passt `));
  assert.deepEqual(w.errors, []);
});

test('820: Personen aus- und wieder einschalten, ohne neu zu laden', dom, async () => {
  const w = await boot(null, { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] }), $ = id => w.document.getElementById(id);
  const btn = k => $('who').querySelector(`[data-k="${k}"]`), requests = w.requests.length;
  btn('p1').click();
  await until(() => w.SMApp.view().ppl.length === 1);
  assert.equal(w.SMApp.view().ppl[0].name, 'Lena');
  assert.equal(btn('p1').getAttribute('aria-pressed'), 'false');
  assert.equal(w.SMApp.people().length, 2, 'Reisende bleiben gespeichert');
  btn('p0').click(); // niemand mehr: wieder alle
  await until(() => w.SMApp.view().ppl.length === 2);
  btn('chill').click();
  await until(() => w.SMApp.view().ppl.length === 1);
  assert.equal(w.SMApp.view().ppl[0].name, 'Tom');
  btn('all').click();
  await until(() => w.SMApp.view().ppl.length === 2);
  assert.equal(w.requests.length, requests, 'keine neue Abfrage');
  assert.deepEqual(w.errors, []);
});
