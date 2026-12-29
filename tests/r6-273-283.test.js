// R6-273 bis R6-283 (IDEEN-runde6.md)
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('R6-273: Gruppe als Text liest sich mit parseGroup wieder gleich', () => {
  const people = [...Object.keys(SM.PRESETS).map((type, i) => ({ name: `Gast${'abcdefghijklmnop'[i]}`, type })), { name: 'Party 1', type: 'chill' }, { name: '3 Musketiere', type: 'sport' }];
  const back = SM.parseGroup(SM.groupText(people));
  assert.deepEqual(back.map(p => [p.name, p.type]), people.map(p => [p.name, p.type]));
  assert.equal(SM.groupText([{ name: 'Lena', type: 'party' }, { name: 'Mia', type: 'chill' }]), 'Lena Party, Mia Chill');
});

test('R6-273: Trennzeichen im Namen zerteilen keine Person', () => {
  assert.equal(SM.parseGroup(SM.groupText([{ name: 'Tom & Jerry, und Co', type: 'sport' }])).length, 1);
});

test('R6-274: Anker im Teilen-Link', () => {
  assert.equal(SM.areaSlug('Gràcia'), 'gracia');
  assert.equal(SM.hashAnchor('#t=abc&a=gracia'), 'gracia');
  assert.equal(SM.hashAnchor('#a=Gr%C3%A0cia'), 'gracia');
  assert.equal(SM.hashAnchor('#t=abc'), '');
  assert.equal(SM.hashAnchor('#a=%'), '');
  const t = SM.shareEncode({ c: 'Wien', fairness: 0.6, people: [{ name: 'Du', type: 'chill' }] });
  assert.equal(SM.shareDecode(t + '&a=neubau').form.c, 'Wien');
});

const read = f => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'web', f), 'utf8');
test('R6-278: Ergebnisse sind eine geordnete Liste', () => {
  for (const f of ['app.html', 'en/app.html']) assert.match(read(f), /<ol id="results" role="list"/);
  assert.match(read('app.js'), /'<li>' \+ SM\.cardHtml\(/);
});

test('R6-279: Fehlerzeilen mit role=alert', () => {
  for (const f of ['app.html', 'en/app.html']) for (const id of ['errMsg', 'anchorErr']) assert.match(read(f), new RegExp(`id="${id}" role="alert"`));
});

test('R6-280: jede Vergleichen-Checkbox nennt ihr Viertel', () => {
  assert.match(read('scoring.js'), /data-k="\$\{k\}" aria-label="\$\{t\('\{name\} vergleichen', \{ name \}\)\}"/);
});

test('R6-281: Clubs sind eine eigene Kategorie; alte Regler gelten weiter', () => {
  assert.deepEqual(SM.categoriesOf({ amenity: 'nightclub' }), ['clubs']);
  assert.deepEqual(SM.categoriesOf({ amenity: 'bar' }), ['party']);
  assert.equal(SM.cleanWeights({ party: -0.5 }).clubs, -0.5, 'vorher gespeichert: Clubs zählten als Party');
  assert.equal(SM.cleanWeights({ party: -0.5, clubs: -1 }).clubs, -1);
  // Teilen-Link von vor R6-281: zehn Regler in fester Reihenfolge
  const old = Buffer.from(JSON.stringify({ c: 'Wien', p: [['A', 'chill', [-5, 10, 0, 0, 0, 0, 0, 0, 0, 0]]] })).toString('base64url');
  const w = SM.shareDecode(old).people[0].custom;
  assert.deepEqual([w.party, w.chill, w.clubs], [-0.5, 1, -0.5]);
});

test('R6-282: Alltag (Supermarkt, Bäcker, Apotheke); ohne Daten zählt es nicht', () => {
  for (const tags of [{ shop: 'supermarket' }, { shop: 'convenience' }, { shop: 'kiosk' }, { shop: 'bakery' }, { amenity: 'pharmacy' }]) assert.deepEqual(SM.categoriesOf(tags), ['daily']);
  const C = globalThis.StayMatchCore, centre = { lat: 48, lon: 16 };
  const area = () => ({ name: 'A', lat: 48, lon: 16 }), poi = (cat) => ({ lat: 48.001, lon: 16, cat });
  const w = { food: 1, daily: 1 };
  const without = SM.annotateCentre(SM.scoreAreas([area()], [poi('food')]), centre)[0];
  assert.equal(without.norm.noData, 'daily');
  assert.equal(SM.personScore(without.norm, w), SM.personScore(without.norm, { food: 1 }));
  assert.deepEqual(SM.breakdown(without.norm, w).map(x => x.key || x.label).length, 1);
  const withShop = SM.annotateCentre(SM.scoreAreas([area()], [poi('food'), poi('daily')]), centre)[0];
  assert.equal(withShop.norm.noData, null);
  assert.match(C.overpassQuery([0, 0, 1, 1]), /supermarket\|convenience\|kiosk\|bakery/);
  assert.match(C.overpassQuery([0, 0, 1, 1]), /pharmacy/);
  assert.equal(SM.parseGroup(SM.groupText([{ name: 'Mo', type: 'daily' }]))[0].type, 'daily');
});

test('R6-283: Ortsnamen in der Sprache der Seite', () => {
  const C = globalThis.StayMatchCore;
  assert.match(C.overpassQuery([0, 0, 1, 1]), /,"name:de","name:en",fee,stars,website;true/);
  const p = { name: 'Staroměstské náměstí', tags: { 'name:de': 'Altstädter Ring', 'name:en': 'Old Town Square' } };
  assert.equal(SM.placeName(p), 'Altstädter Ring');
  globalThis.SM_LANG = 'en';
  try { assert.equal(SM.placeName(p), 'Old Town Square'); assert.equal(SM.placeName({ name: 'X', tags: { 'name:de': 'Y' } }), 'X'); } finally { delete globalThis.SM_LANG; }
  assert.equal(SM.placeName({ name: 'X' }), 'X');
});

test('R6-282: einzelne Bäcker aus alten Daten zählen nicht als erhobene Versorgung', () => {
  const C = globalThis.StayMatchCore, row = o => ({ lat: 48, lon: 16, ...o });
  const old = C.splitRows([row({ amenity: 'cafe', shop: 'bakery' })], SM.categoriesOf).raw.map(p => p.cat);
  assert.deepEqual(old, ['chill']);
  // Apotheken allein (fragt die App auch zur Anzeige ab) heißen noch nicht, dass „Alltag“ erhoben wurde
  const onlyPharmacy = C.splitRows([row({ amenity: 'pharmacy' })], SM.categoriesOf).raw.map(p => p.cat);
  assert.deepEqual(onlyPharmacy, []);
  const neu = C.splitRows([row({ amenity: 'cafe', shop: 'bakery' }), row({ amenity: 'pharmacy' }), row({ shop: 'supermarket' })], SM.categoriesOf).raw.map(p => p.cat);
  assert.deepEqual(neu, ['chill', 'daily', 'daily', 'daily']);
});

test('R6-282: Städtevergleich zählt „Alltag“ ohne Daten nicht mit', () => {
  const V = require('../web/vergleich.js');
  const area = daily => { const sums = Object.fromEntries(Object.keys(globalThis.StayMatch.CATEGORIES).map(k => [k, k === 'daily' ? daily : 5]));
    const norm = { ...sums }; Object.defineProperty(norm, 'noData', { value: daily ? null : 'daily' }); return { sums, norm, counts: sums, centerDist: 0 }; };
  const cities = [{ areas: [area(0)] }];
  V.poolNorms(cities);
  assert.equal(cities[0].areas[0].pnorm.noData, 'daily');
});

test('R6-277: app.js und app-boot.js hängen Leaflet nur einmal ein', () => {
  const fs = require('node:fs'), path = require('node:path');
  // R6-233: app-boot.js lädt Leaflet nicht mehr vor; nur app.js hängt das Skript ein, mit einem gemeinsamen Versprechen für alle Aufrufer
  const read = f => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
  assert.doesNotMatch(read('app-boot.js'), /vendor\/leaflet/);
  assert.match(read('app.js'), /leafletP = leafletP \|\| Promise\.all/);
});

test('R6-273: auch die englischen Typnamen liest parseGroup wieder', () => {
  require('../web/i18n.js'); require('../web/i18n-en-app.js'); require('../web/i18n-en-scoring.js');
  globalThis.SM_LANG = 'en';
  try {
    for (const type of Object.keys(SM.PRESETS)) assert.deepEqual(SM.parseGroup(SM.groupText([{ name: 'Lena', type }])).map(p => [p.name, p.type]), [['Lena', type]], type);
  } finally { delete globalThis.SM_LANG; }
});
