// R6-315 bis R6-324: Suchleiste, Städte-Duell, Luxus, Ruhe, Balken, Fairness, Vergleich, Trefferflächen, Boroughs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../web/scoring.js');
const V = require('../web/vergleich.js');
const { hasDom, web } = require('./helpers/app-dom.js');
const SM = globalThis.StayMatch;
const dom = { skip: !hasDom && 'jsdom fehlt' };
const read = f => fs.readFileSync(path.join(web, f), 'utf8');

const localFetch = async u => ({ ok: true, status: 200, json: async () => JSON.parse(read(String(u).replace(/^\//, '').replace(/\?.*$/, ''))) });

test('R6-316: je Stadt Zahl guter Viertel und Spanne der Gruppe; allein keine Spanne', async () => {
  const { cities } = await V.loadCities(localFetch, '/data/');
  const two = V.rankCities(cities, [{ name: 'A', type: 'party' }, { name: 'B', type: 'chill' }]);
  for (const r of two.filter(r => !r.empty)) {
    assert.ok(Number.isInteger(r.good) && r.good >= 0 && r.good <= r.areaCount, r.id);
    assert.ok(r.spread[0] <= r.spread[1]);
  }
  assert.ok(two.some(r => r.good > 0));
  assert.equal(V.rankCities(cities, [{ name: 'A', type: 'party' }])[0].spread, null);
});

test('R6-316: zwei Städte wählen zeigt nur diese beiden, mit Vorsprung zueinander', dom, async () => {
  const { JSDOM } = require('jsdom');
  for (const [file, label] of [['vergleich.html', /Gute Viertel/], ['en/compare.html', /Good areas/]]) {
    const w = new JSDOM(read(file), { url: 'http://localhost/' + file, runScripts: 'outside-only' }).window, $ = id => w.document.getElementById(id);
    w.fetch = localFetch;
    w.matchMedia = () => ({ matches: false });
    w.localStorage.setItem('sm_people', JSON.stringify([{ name: 'A', type: 'party' }, { name: 'B', type: 'chill' }]));
    for (const f of ['core.js', 'i18n.js', 'scoring.js', 'gruppe.js', 'vergleich.js']) w.eval(read(f));
    $('cmp').dispatchEvent(new w.Event('submit', { cancelable: true }));
    for (let i = 0; i < 3000 && ($('out').hidden || $('go').disabled); i++) await new Promise(r => setTimeout(r, 20));
    assert.equal($('duel').hidden, false);
    const rows = () => [...$('out').querySelectorAll('li')];
    assert.ok(rows().length >= 18);
    const pick = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event('change', { bubbles: true })); };
    pick('duelA', 'lissabon'); assert.ok(rows().length >= 18, 'eine Stadt allein filtert nicht');
    pick('duelB', 'wien'); await new Promise(r => setTimeout(r, 10));
    assert.equal(rows().length, 2);
    assert.match(rows()[0].textContent, label);
    assert.match(rows()[0].querySelector('.why').textContent, /Lisb|Lissabon|Wien|Vienna/);
  }
});

const { bootApp, search, tick } = require('./helpers/app-dom.js');
const set = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('R6-317: mit Luxus-Wunsch kein „Geheimtipp“, dafür Budget-Passung, die dem Budget folgt', dom, async () => {
  assert.deepEqual(SM.budgetFit(3, 199), { fits: false, need: 200 });
  assert.equal(SM.budgetFit(1, 120).fits, true);
  assert.equal(SM.budgetFit(2, 0), null);
  const w = bootApp({ storage: { sm_wishes: ['luxury'] } }), $ = id => w.document.getElementById(id);
  set(w, 'budgetMode', 'night'); set(w, 'budget', '500');
  await search(w, 'Salzburg');
  assert.doesNotMatch($('results').textContent, /Geheimtipp/);
  assert.match($('results').textContent, /Budget passt zur Lage/);
  set(w, 'budget', '50'); await tick(450);
  assert.match($('results').textContent, /Budget knapp für diese Lage/);
  assert.doesNotMatch($('results').textContent, /Budget passt zur Lage/);
  assert.deepEqual(w.errors, []);
});

test('R6-318: Wunsch „Ruhig“ senkt Bars und Clubs für alle, auch in der Aufschlüsselung', dom, async () => {
  assert.deepEqual(SM.quietWish({ party: 1, clubs: -0.9, chill: 0.5 }), { party: 0.7, clubs: -1, chill: 0.5 });
  const storage = { sm_people: [{ name: 'A', type: 'nightowl' }, { name: 'B', type: 'sights' }], sm_wishes: [] };
  const w = bootApp({ storage }), weights = () => w.SMApp.view().ppl.map(p => p.w.party);
  await search(w, 'Salzburg');
  const before = weights();
  w.document.querySelector('#wishes input[value="quiet"]').click(); await tick(50);
  assert.deepEqual(weights(), before.map(v => Math.round((v - 0.3) * 10) / 10));
  assert.deepEqual(w.errors, []);
});

test('R6-319: Balken zeigen den Anteil, nicht seine Wurzel', () => {
  const half = 0.9 * Math.sqrt(0.5);
  assert.equal(Math.round(SM.shownShare({ party: half }, 'party') * 100), 50);
  assert.equal(SM.shownShare({ party: 0.95 }, 'party'), 1);
  assert.equal(SM.shownShare({ transit: 0.5 }, 'transit'), 0.5);
});

test('R6-320: Fairness-Regler nur mit Mitreisenden', dom, () => {
  const w = bootApp(), $ = id => w.document.getElementById(id);
  assert.equal($('fairWrap').hidden, true);
  $('addPerson').click();
  assert.equal($('fairWrap').hidden, false);
  w.document.querySelector('#people .person > button:nth-child(4)').click();
  assert.equal($('fairWrap').hidden, true);
});

const compare = (w, ...idx) => idx.forEach(i => w.document.querySelector(`#area-${i} input[data-k]`).click());

test('R6-321: Vergleich nennt Bahn, Zentrum und Preislage; ✓ nur für den kürzeren Weg', dom, async () => {
  const facts = SM.compareFacts([{ nearest: { transit: null }, centerDist: 1200, tier: 3 }, { nearest: { transit: 200 }, centerDist: 1200, tier: 1 }]);
  assert.deepEqual(facts.map(f => f.cells), [['–', '200 m'], ['1,2 km', '1,2 km'], ['€€€', '€']]);
  assert.deepEqual(facts.map(f => f.wins), [[false, true], [false, false], [false, false]]);
  const w = bootApp();
  await search(w, 'Salzburg');
  compare(w, 0, 1);
  const heads = [...w.document.querySelectorAll('#compare tbody th')].map(x => x.textContent);
  for (const l of ['Abstand zur Bahn', 'Abstand zum Zentrum', 'Preislage (Schätzung)']) assert.ok(heads.includes(l), l);
  assert.deepEqual(w.errors, []);
});

test('R6-322: ein Viertel außerhalb der Top-Liste bleibt im Vergleich', dom, async () => {
  const w = bootApp(), $ = id => w.document.getElementById(id);
  await search(w, 'Wien');
  compare(w, 6, 7);
  const caption = () => w.document.querySelector('#compare caption')?.textContent;
  const before = caption(), names = () => w.SMApp.view().ranked.map(a => a.name);
  const picked = [6, 7].map(i => names()[i]);
  assert.ok(before);
  let dropped = false;
  for (const mode of ['center', 'upscale', 'cheap', 'transit']) {
    $('sort').value = mode; $('sort').dispatchEvent(new w.Event('change')); await tick(50);
    dropped ||= picked.some(n => !names().includes(n));
    assert.equal(caption(), before, mode);
  }
  assert.ok(dropped, 'mindestens eine Sortierung nimmt ein verglichenes Viertel aus der Liste');
  assert.deepEqual(w.errors, []);
});

test('R6-323: Haken-Zeilen und summary haben 24 px, am Handy 44 px', () => {
  const css = read('app.css');
  assert.match(css, /label:has\(> input\[type=checkbox\]\), summary \{ min-height:24px; \}/);
  assert.match(css, /@media \(max-width:900px\) \{\s*label:has\(> input\[type=checkbox\]\) \{ min-height:44px;[^]*?summary \{ min-height:44px;/);
});

test('R6-324: Boroughs sind Viertel, wenn es sonst wenige gibt, sonst nicht', () => {
  const C = require('../web/core.js');
  const row = (place, name, i) => ({ lat: 51.4 + i * 0.03, lon: -0.1, place, name });
  const names = rows => SM.buildData(rows).areas.map(a => a.name);
  assert.ok(C.overpassQuery([51.4, -0.2, 51.6, 0]).includes('borough'));
  assert.deepEqual(names([row('suburb', 'Soho', 0), row('borough', 'Camden', 1), row('borough', 'Hackney', 2)]), ['Soho', 'Camden', 'Hackney']);
  const many = Array.from({ length: 10 }, (_, i) => row('suburb', 'S' + i, i));
  assert.equal(names([row('borough', 'Camden', 20), ...many]).includes('Camden'), false);
});
