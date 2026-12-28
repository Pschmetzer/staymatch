// R6-306 bis R6-314: Viertel-Finder (Familienhinweis, Karte, Kontrast, Handy, Stärken)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, tick, until, search, hasDom, web } = require('./helpers/app-dom.js');

const read = f => fs.readFileSync(path.join(web, f), 'utf8');
const set = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('R6-306: Kinder ohne Familie-Typ: Hinweis mit Knopf, der nur das Kinder-Gewicht setzt', { skip: !hasDom }, async () => {
  const w = bootApp(), $ = id => w.document.getElementById(id);
  assert.equal($('kidsHint').hidden, true, 'ohne Kinder kein Hinweis');
  set(w, 'kids', '2');
  assert.equal($('kidsHint').hidden, false);
  assert.match($('kidsHint').textContent, /Spielplätze/);
  $('kidsFamily').click();
  const p = JSON.parse(w.localStorage.getItem('sm_people'))[0];
  assert.equal(p.type, 'sights', 'Typ bleibt');
  assert.equal(p.custom.kids, 1);
  assert.equal(p.custom.sights, 1, 'andere Gewichte bleiben');
  assert.equal($('kidsHint').hidden, true);
  $('undoBtn').click();
  assert.equal(JSON.parse(w.localStorage.getItem('sm_people'))[0].custom, undefined, 'Rückgängig');
  assert.equal($('kidsHint').hidden, false);
});

test('R6-306: mit Familie in der Gruppe oder nur Babys kein Hinweis; in Gruppen mit Namen', { skip: !hasDom }, async () => {
  const fam = bootApp({ storage: { sm_people: [{ name: 'A', type: 'party' }, { name: 'B', type: 'family' }] } });
  set(fam, 'kids', '1');
  assert.equal(fam.document.getElementById('kidsHint').hidden, true);
  const group = bootApp({ storage: { sm_people: [{ name: 'Ada', type: 'party' }, { name: 'Ben', type: 'chill' }] } });
  set(group, 'babys', '1');
  assert.equal(group.document.getElementById('kidsHint').hidden, true, 'Babys brauchen keine Spielplätze');
  set(group, 'kids', '1');
  assert.equal(group.document.getElementById('kidsFamily').textContent, 'Ja, für Ada');
});

test('R6-306: eine „ruhige“ Person wird nicht umgestellt', { skip: !hasDom }, async () => {
  require('../web/scoring.js');
  const quiet = { name: 'Q', ...globalThis.StayMatch.typePerson('quiet') };
  const w = bootApp({ storage: { sm_people: [quiet] } });
  set(w, 'kids', '1');
  assert.equal(w.document.getElementById('kidsHint').hidden, true);
});

test('Vorab-Stand: Favoriten, die darin fehlen, bleiben gespeichert', { skip: !hasDom }, async () => {
  const w = bootApp({ storage: { sm_fav: { salzburg: ['Gibt es nicht@47.80000'] } } });
  await search(w, 'Salzburg');
  assert.ok(Object.values(JSON.parse(w.localStorage.getItem('sm_fav'))).flat().includes('Gibt es nicht@47.80000'));
});

// Minimales Leaflet: zählt nur, wie oft Schichtgruppen gebaut werden
function fakeLeaflet(w, mobile = false) {
  const calls = { groups: 0 };
  const any = () => { const o = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : o), apply: () => o, construct: () => o }); return o; };
  const stub = any();
  w.L = new Proxy({}, { get: (_, k) => (k === 'layerGroup' ? () => { calls.groups++; return stub; } : k === 'map' ? (_, o) => { calls.map = o; return stub; } : k === 'Browser' ? { mobile } : k === 'Control' ? { extend: () => function () { return stub; } } : stub[k]) });
  return calls;
}

test('R6-307: Karte baut Schichten nur bei geänderter Rangliste oder Karten-Option neu', { skip: !hasDom }, async () => {
  let calls;
  const w = bootApp({ storage: { sm_people: [{ name: 'Ada', type: 'party' }, { name: 'Ben', type: 'chill' }] }, beforeScripts: x => { calls = fakeLeaflet(x); } });
  const $ = id => w.document.getElementById(id);
  await search(w, 'Salzburg');
  await until(() => calls.groups > 0);
  const n = calls.groups;
  const name = w.document.querySelector('#people input');
  name.value = 'Adele'; name.dispatchEvent(new w.Event('input', { bubbles: true }));
  await tick(400);
  assert.equal(calls.groups, n, 'neuer Name: nichts neu gezeichnet');
  assert.match($('results').textContent, /Adele/, 'gerechnet wurde trotzdem');
  $('mapWho').value = '0'; $('mapWho').dispatchEvent(new w.Event('change'));
  assert.ok(calls.groups > n, 'andere Person auf der Karte: neu gezeichnet');
  const m = calls.groups;
  $('radius').value = '1200'; $('radius').dispatchEvent(new w.Event('change'));
  await tick(500);
  assert.ok(calls.groups > m, 'anderer Umkreis: neu gezeichnet');
  assert.deepEqual(w.errors, []);
});

test('R6-308: Gesamtwert hat eine Rückfallfarbe und bleibt beim Drucken und im Kontrastmodus sichtbar', () => {
  const css = read('app.css'); // CSS liegt seit R6-234 in app.css
  assert.match(css, /\.score \{[^}]*color:var\(--accent\)/);
  assert.match(css, /@supports[^\n]*\.score \{[^}]*color:transparent/);
  assert.match(css, /@media print \{ \.result \.score \{[^}]*color:#000/);
  assert.match(css, /forced-colors: active[\s\S]*?\.result \.score \{[^}]*color:CanvasText/);
});

test('R6-309: Städte-Chips scrollen am Handy waagrecht und bleiben 44 px hoch', () => {
  const rule = /@media \(max-width:900px\) \{ \.cities \{[^}]*\} \.cities button \{[^}]*\}/.exec(read('app.css'))[0];
  for (const want of ['flex-wrap:nowrap', 'overflow-x:auto', 'white-space:nowrap', 'min-height:44px']) assert.ok(rule.includes(want), want);
});

// R6-310: fehlt nach einem Umbau eine ID, wirft app.js beim Laden und die ganze Seite ist tot
test('R6-310: jede ID, die app.js mit $() sucht, gibt es in app.html und en/app.html', () => {
  const js = read('app.js'), made = js + read('scoring.js');
  const used = new Set([...js.matchAll(/\$\('([\w-]+)'\)/g)].map(m => m[1]));
  for (const m of js.matchAll(/\[((?:'[\w-]+',?\s*)+)\]\.forEach\(id =>/g)) for (const [, id] of m[1].matchAll(/'([\w-]+)'/g)) used.add(id); // ['kids', …].forEach(id => $(id))
  assert.ok(used.size > 60, `nur ${used.size} IDs gefunden, Suchmuster veraltet?`);
  // Erst zur Laufzeit erzeugt: die Stelle muss es noch geben
  const dynamic = ['cmpClose', 'emptyActions', 'linkFavs', 'nameSuggest', 'shareFallback'];
  for (const id of dynamic) assert.match(made, new RegExp(`id="${id}"|\\.id = '${id}'`), `${id} wird nirgends erzeugt`);
  for (const m of js.matchAll(/\$\('([\w-]+-)' \+/g)) assert.ok(made.includes(`id="${m[1]}\${`), `${m[1]}… wird nirgends erzeugt`); // area-0, bd-0
  for (const page of ['app.html', 'en/app.html']) {
    const have = new Set([...read(page).matchAll(/\sid="([\w-]+)"/g)].map(m => m[1]));
    const missing = [...used].filter(id => !have.has(id) && !dynamic.includes(id) && !id.endsWith('-'));
    assert.deepEqual(missing, [], `${page}: fehlende IDs`);
  }
});

test('R6-311: LABELS, POI_COLORS und Übersetzungen decken alle CATEGORIES ab', () => {
  const { CATEGORIES } = require('../web/core.js');
  const keys = src => [...src.matchAll(/(?:^|[{,]\s*)(\w+):/g)].map(m => m[1]);
  const table = (file, name) => keys(new RegExp(`const ${name} = (\\{.*\\});`).exec(read(file))[1].replace(/'[^']*'/g, "''"));
  // R6-242: Namen und Symbole stehen nur in core.js (keine Listen LABEL_TXT und CAT_T mehr)
  for (const [k, c] of Object.entries(CATEGORIES)) assert.ok(c.label && c.short && c.icon, k);
  for (const [file, name] of [['map-layers.js', 'POI_COLORS']]) {
    const have = table(file, name);
    assert.deepEqual(Object.keys(CATEGORIES).filter(k => !have.includes(k)), [], `${name} in ${file}`);
  }
});

test('R6-311: eine Kategorie ohne Eintrag bekommt den Namen aus core.js', () => {
  const C = require('../web/core.js');
  C.CATEGORIES.neu = { label: 'Neuland', tags: [] };
  try {
    delete require.cache[require.resolve('../web/scoring.js')]; // frisch laden, frühere Tests haben es schon geladen
    require('../web/scoring.js');
    const SM = globalThis.StayMatch;
    assert.deepEqual([SM.LABELS.neu[0], SM.LABELS.neu[1]], ['📍', 'Neuland']);
    assert.equal(SM.LABELS.party[0], '🍸');
  } finally { delete C.CATEGORIES.neu; }
});

// R6-312: ein neuer Typ ohne Eintrag in TYPE_WORDS würde von „Text einfügen“ nie erkannt
test('R6-312: jeder Preset-Typ wird aus Text erkannt und hat genau die Gewichte der CATEGORIES', () => {
  require('../web/scoring.js');
  const { CATEGORIES, PRESETS } = require('../web/core.js');
  for (const [key, p] of Object.entries(PRESETS)) {
    const word = p.label.replace(/^[^\p{L}]+/u, '').split('/')[0]; // „✨ Luxus/Komfort“ → „Luxus“
    assert.equal(globalThis.StayMatch.parseGroup(`Ada ${word}`)[0].type, key, `„${word}“ fehlt in TYPE_WORDS (scoring.js)`);
    assert.deepEqual(Object.keys(p.w).sort(), Object.keys(CATEGORIES).sort(), `Gewichte von ${key}`);
  }
});

test('R6-313: Stärken kommen aus den größten positiven Beiträgen und sind wirklich gut', () => {
  require('../web/scoring.js');
  const SM = globalThis.StayMatch, { CATEGORIES } = require('../web/core.js');
  const zero = () => Object.fromEntries(Object.keys(CATEGORIES).map(k => [k, 0]));
  const a = { norm: { ...zero(), party: 0.9, food: 0.5, sights: 0.4, transit: 1 }, counts: { ...zero(), party: 23, food: 4, sights: 12, transit: 3 }, nearest: { transit: 180 } };
  const ppl = [{ name: 'A', type: 'party', w: { party: 1, food: 0.4, sights: 0.1, transit: 0.4 } }];
  assert.deepEqual(SM.strengths(a, ppl, { party: 11, food: 30, sights: 5 }), ['party', 'transit', 'sights'], 'Essen liegt unter dem Stadtschnitt');
  assert.deepEqual(SM.strengths({ ...a, nearest: { transit: 900 } }, ppl, { party: 11, food: 30, sights: 5 }), ['party', 'sights'], 'weite Bahn ist keine Stärke');
  assert.deepEqual(SM.strengths(a, [{ name: 'B', w: { party: -1 } }], {}), [], 'nur Abneigungen: nichts');
  const stats = SM.cityStats([{ counts: { party: 22 } }, { counts: { party: 25 } }]); // Schnitt 23,5, angezeigt 24
  assert.equal(stats.party, 24);
  assert.deepEqual(SM.strengths({ ...a, counts: { ...zero(), party: 24 } }, [{ name: 'C', w: { party: 1 } }], stats), ['party']);
});

test('R6-313: die Karten nennen die Stärken (deutsch und ohne Platzhalter)', { skip: !hasDom }, async () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Ada', type: 'party' }] } });
  await search(w, 'Salzburg');
  const first = w.document.querySelector('#results article').textContent;
  assert.match(first, /Das spricht dafür: (\d+ |Bahn \d+ m)/);
  assert.doesNotMatch(first, /\{\w+\}/);
  assert.deepEqual(w.errors, []);
});

test('R6-314: am Handy zieht ein Finger nicht die Karte, die Legende nennt zwei Finger; am Rechner wie bisher', { skip: !hasDom }, async () => {
  for (const mobile of [true, false]) {
    let calls;
    const w = bootApp({ beforeScripts: x => { calls = fakeLeaflet(x, mobile); } });
    await search(w, 'Salzburg');
    await until(() => calls.map);
    assert.equal(calls.map.dragging, !mobile);
    assert.equal(/Mit zwei Fingern bewegen/.test(w.document.getElementById('mapLegend').textContent), mobile);
  }
});

test('R7-207: nach dem Theme-Wechsel zeichnet die Karte in den neuen Farben', { skip: !hasDom }, async () => {
  let calls;
  const w = bootApp({ beforeScripts: x => { calls = fakeLeaflet(x); } });
  const root = w.document.documentElement;
  let accent = '#d70466';
  w.getComputedStyle = () => ({ getPropertyValue: n => (n === '--accent' ? accent : '') }); // jsdom löst keine CSS-Variablen auf
  await search(w, 'Salzburg');
  await until(() => calls.groups > 0);
  const n = calls.groups;
  accent = '#ee6074'; root.dataset.theme = 'dark';
  await tick(20);
  assert.ok(calls.groups > n, 'neu gezeichnet');
  assert.deepEqual(w.errors, []);
});
