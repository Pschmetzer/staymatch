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
  w.document.documentElement.dataset.staymatchExtension = '1'; // Plugin da: die Reise wird gespeichert
  const saved = () => JSON.parse(w.localStorage.getItem('sm_trip'))?.people.length;
  await until(() => saved() === 2);
  btn('p1').click();
  await until(() => w.SMApp.view().ppl.length === 1);
  assert.equal(w.SMApp.view().ppl[0].name, 'Lena');
  assert.equal(btn('p1').getAttribute('aria-pressed'), 'false');
  assert.equal(w.SMApp.people().length, 2, 'Reisende bleiben gespeichert');
  w.document.getElementById('budget').value = '900'; w.document.getElementById('budget').dispatchEvent(new w.Event('input'));
  assert.equal(saved(), 2, 'das Plugin behält die ganze Gruppe');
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

test('821: Schlafenszeit ersetzt die Lärm-Regel des Typs, Summe und Link stimmen', () => {
  const SM = require('../web/scoring.js') && globalThis.StayMatch;
  const norm = { party: 0.5, chill: 0.5, sights: 0.5, food: 0.5, transit: 0.5 };
  Object.defineProperty(norm, 'noise', { value: 1, enumerable: false });
  Object.defineProperty(norm, 'quiet', { value: 0.2, enumerable: false }); // lautes Viertel
  const score = p => SM.groupScore(norm, [p], 0.6).scores[0];
  const chill = { name: 'A', type: 'chill' }, party = { name: 'B', type: 'party' };
  assert.ok(score({ ...chill, bed: 2 }) > score(chill), 'wer spät schläft, dem ist der Straßenlärm egal');
  assert.ok(score({ ...party, bed: 21 }) !== score(party), 'früh schlafen zählt auch beim Party-Typ');
  assert.equal(score({ ...chill, bed: 0 }) > score({ ...chill, bed: 22 }), true);
  for (const p of [{ ...chill, bed: 22 }, { ...party, bed: 0 }]) assert.equal(SM.breakdown(norm, SM.weightsOf(p), score(p), p).reduce((n, x) => n + x.pts, 0), score(p));
  assert.equal(SM.cleanPerson({ name: 'x', bed: 0 }).bed, 0);
  assert.equal(SM.cleanPerson({ name: 'x', bed: 7 }).bed, undefined);
  assert.equal(SM.cleanPerson({ name: 'x', bed: '__proto__' }).bed, undefined);
  const back = SM.shareDecode(SM.shareEncode({ people: [{ name: 'A', type: 'chill', bed: 0 }, { name: 'B', type: 'party' }], wishes: [], fairness: 0.6 }));
  assert.deepEqual(back.people.map(p => p.bed), [0, undefined]);
});

test('821: Auswahl an jeder Person wird gespeichert', dom, async () => {
  const w = await boot(null), sel = () => w.document.querySelector('#people .bedtime');
  sel().value = '22'; sel().dispatchEvent(new w.Event('change'));
  assert.equal(JSON.parse(w.localStorage.getItem('sm_people'))[0].bed, 22);
  assert.equal(sel().value, '22');
  assert.deepEqual(w.errors, []);
});

test('822: Parkhäuser und P+R mit dem Auto, Bahnhof mit dem Zug', () => {
  const SM = globalThis.StayMatch || (require('../web/scoring.js'), globalThis.StayMatch);
  const a = { lat: 38.7, lon: -9.1, norm: { party: 1 } };
  const near = { lat: 38.7001, lon: -9.1 }, far = { lat: 38.8, lon: -9.1 };
  P.annotateArrival([a], 'car', [near, near, near, { ...near, park_ride: 'yes' }], 800);
  assert.ok(a.norm.arrive > 0.95 && a.arrival.garages === 3);
  P.annotateArrival([a], 'train', [far], 800);
  assert.equal(a.norm.arrive, 0);
  P.annotateArrival([a], 'train', [{ ...near, name: 'Santa Apolónia' }], 800);
  assert.equal(a.norm.arrive, 1);
  const p = { name: 'x', type: 'party' }, score = SM.groupScore(a.norm, [p]).scores[0];
  assert.equal(SM.breakdown(a.norm, SM.weightsOf(p), score, p).reduce((n, x) => n + x.pts, 0), score);
  P.annotateArrival([a], '', null, 800);
  assert.equal('arrive' in a.norm, false);
});

test('822: Auswahl fragt OpenStreetMap, ändert die Wertung und nennt den Bahnhof', dom, async () => {
  let pt;
  const w = await boot(() => `${pt.lat}\t${pt.lon}\tHauptbahnhof`), $ = id => w.document.getElementById(id);
  pt = w.SMApp.view().ranked[0];
  $('arrivalMode').value = 'train'; $('arrivalMode').onchange();
  await until(() => /Bahnhof Hauptbahnhof: 0 m/.test($('results').textContent));
  assert.equal(JSON.parse(w.localStorage.getItem('sm_arrival')), 'train');
  $('arrivalMode').value = ''; $('arrivalMode').onchange();
  await until(() => !/Hauptbahnhof/.test($('results').textContent));
  assert.deepEqual(w.errors, []);
});

test('823: nach Zeit sortiert, Wartezeit bis zum Schlüssel', () => {
  const r = P.arrivalPlan([{ name: 'A', at: '2027-01-05T16:00' }, { name: 'B', at: '' }, { name: 'C', at: '2027-01-05T14:30' }, { name: 'D', at: '2027-01-04T23:00' }], 'A');
  assert.deepEqual(r.map(x => [x.name, x.wait, x.key]), [['D', 1020, false], ['C', 90, false], ['A', 0, true], ['B', 0, false]]);
  assert.deepEqual(P.arrivalPlan([{ name: 'A', at: 'kaputt' }], '').map(x => x.at), ['']);
});

test('823: Ankunftsplan eintragen, speichern und kopieren', dom, async () => {
  const w = await boot(null, { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] }), $ = id => w.document.getElementById(id);
  let copied = '';
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async s => { copied = s; } } });
  $('arrivalPlan').open = true; $('arrivalPlan').dispatchEvent(new w.Event('toggle'));
  const set = (el, v) => { el.value = v; el.onchange(); };
  const [lena, tom] = $('planRows').children;
  set(lena.querySelectorAll('input')[0], '2027-01-05T16:00');
  set(tom.querySelectorAll('input')[0], '2027-01-05T14:00');
  set(tom.querySelectorAll('input')[1], 'Zug');
  set($('planKey'), 'Lena'); set($('planSpot'), 'Bar Central');
  const lines = [...$('planList').children].map(li => li.textContent);
  assert.match(lines[0], /14:00 Tom \(Zug\) · wartet 2 Std\. 0 Min\. hier: Bar Central/);
  assert.match(lines[1], /16:00 Lena · holt den Schlüssel/);
  await $('planCopy').onclick();
  assert.match(copied, /^Ankunftsplan\n/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_arrivalplan')).key, 'Lena');
  assert.deepEqual(w.errors, []);
});

test('824: häufigste Küchen im Umkreis, je Lokal einmal', () => {
  const SM = globalThis.StayMatch || (require('../web/scoring.js'), globalThis.StayMatch);
  assert.ok(SM);
  const a = { lat: 38.7, lon: -9.1 }, at_ = (cuisine, lat = 38.7) => ({ lat, lon: -9.1, cuisine });
  const pts = [at_('tapas;ramen'), at_('tapas'), at_('Ramen'), at_('ramen;ramen'), at_('regional'), at_('regional'), at_('vegan'), at_('sushi', 39), at_('sushi', 39)];
  assert.deepEqual(P.topCuisines(a, pts, 800), ['ramen', 'tapas']);
});

test('824: Knopf schreibt die Zeile auf die Karten', dom, async () => {
  let pt;
  const w = await boot(() => ['tapas;ice_cream', 'tapas;ice_cream', 'poke_bowl', 'poke_bowl', 'poke_bowl'].map(c => `${pt.lat}\t${pt.lon}\t${c}`).join('\n')), $ = id => w.document.getElementById(id);
  pt = w.SMApp.view().ranked[0];
  $('foodBtn').click();
  await until(() => !$('foodBtn').disabled);
  assert.match($('area-0').textContent, /Viel Poke bowl, Eis, Tapas\./);
  assert.deepEqual(w.errors, []);
});

test('825: Name aus dem Typ-Mix, würfelbar', () => {
  require('../web/i18n.js'); globalThis.StayMatchI18n = require('../web/i18n.js');
  const ppl = [{ type: 'culture' }, { type: 'culture' }, { type: 'party' }];
  assert.equal(P.groupName(ppl, 0), 'Die Feierabend-Kulturtruppe');
  assert.notEqual(P.groupName(ppl, 1), P.groupName(ppl, 0));
  assert.match(P.groupName([{ type: 'chill' }, { type: 'chill' }], 0), /^Die Siesta-Hängemattentruppe$/);
  assert.match(P.groupName([{ type: '__proto__' }], 3), /^Die /);
});

test('825: Name wird als Reisename übernommen', dom, async () => {
  const w = await boot(null), $ = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(web, 'app-trips.js'), 'utf8'));
  $('groupNameBox').open = true; $('groupNameBox').dispatchEvent(new w.Event('toggle'));
  $('groupNameUse').click();
  assert.equal($('tripName').value, $('groupName').textContent.slice(0, 40));
  assert.deepEqual(w.errors, []);
});
