// Backlog Runde 6, Nr. 295–304 (Viertel-Finder).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { bootApp, tick, search, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: hasDom ? false : 'jsdom fehlt (npm ci --prefix tests)' };
const read = f => fs.readFileSync(`${__dirname}/../${f}`, 'utf8');

test('R6-295: „Neu beginnen“ fragt nach und behält nur die Favoriten', dom, async () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Lena', type: 'party' }], sm_fair: 0.8, sm_fav: { wien: ['A@48.2'] }, sm_groups: [], other: 1 }, url: 'http://localhost/app?c=Wien' });
  const btn = w.document.getElementById('restart');
  w.confirm = () => false; btn.click();
  assert.ok(w.localStorage.getItem('sm_people'), 'ohne Zustimmung passiert nichts');
  w.confirm = () => true; btn.click();
  assert.deepEqual(Object.keys(w.localStorage).sort(), ['other', 'sm_fav']);
  assert.equal(w.location.search, '');
});

test('R6-296: Chips schalten egal → wichtig → sehr wichtig → stört, Regler nur unter „Experte“', dom, () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Du', type: 'chill' }] } });
  const $ = id => w.document.getElementById(id);
  $('people').querySelector('.tunebtn').click();
  const chip = $('people').querySelector('[data-w="sport"]'), range = $('people').querySelector('[data-k="sport"]');
  assert.equal(range.closest('details').open, false);
  const seen = [chip.textContent];
  for (let i = 0; i < 4; i++) { chip.click(); seen.push(chip.textContent); }
  assert.deepEqual(seen.map(x => x.split(': ')[1]), ['egal', 'wichtig', 'sehr wichtig', 'stört', 'egal']);
  chip.click(); // wichtig
  assert.equal(range.value, '5');
  assert.equal(JSON.parse(w.localStorage.getItem('sm_people'))[0].custom.sport, 0.5);
  range.value = '-3'; range.dispatchEvent(new w.Event('input'));
  assert.match(chip.textContent, /stört/);
  $('people').querySelector('[data-veto="party"]').click(); // lieber nicht
  $('people').querySelector('[data-veto="party"]').click(); // nie
  assert.deepEqual(JSON.parse(w.localStorage.getItem('sm_people'))[0].veto, ['party']);
});

// Vorab-Dateien ohne die neuen Spalten: auf dem Hauptzweig verwirft app.js sie noch (behoben in PR #183/#196), darum hier ergänzen
const withCols = async (u, opt, local) => {
  if (!/data\/(?!index)\w+\.json$/.test(u)) return undefined;
  const d = await (await local(u)).json(), add = ['wheelchair', 'dog'].filter(f => !d.fields.includes(f));
  const out = { ...d, fields: [...d.fields, ...add], rows: d.rows.map(r => [...r, ...add.map(() => '')]) };
  return { ok: true, status: 200, json: async () => out };
};
const boot = (people, more = {}) => bootApp({ storage: { sm_people: people, ...more }, fetch: withCols });
const two = [{ name: 'Lena', type: 'party' }, { name: 'Tom Berg', type: 'chill' }];

test('R6-297: feste Personenfarbe mit Initialen in Chips, Aufschlüsselung, Vergleich und Formular', dom, async () => {
  const w = boot(two);
  const $ = id => w.document.getElementById(id);
  assert.ok($('people').querySelectorAll('.person')[1].classList.contains('pc1'));
  await search(w, 'Wien');
  const chips = $('results').querySelector('.chips').querySelectorAll('.chip');
  assert.deepEqual([...chips].map(c => c.querySelector('.pbadge').textContent), ['LE', 'TB']);
  assert.equal(chips[0].querySelector('.pbadge').getAttribute('aria-hidden'), 'true');
  chips[1].click();
  assert.ok($('bd-0').classList.contains('pc1'));
  assert.ok($('bd-0').querySelector('.pbadge.pc1'));
  const boxes = $('results').querySelectorAll('input[data-k]');
  for (const b of [boxes[0], boxes[1]]) { b.checked = true; b.dispatchEvent(new w.Event('change', { bubbles: true })); }
  assert.ok($('compare').querySelector('th .pbadge.pc0'));
});

test('R6-298: „lieber nicht“ zieht Punkte ab statt auszuschließen, übersteht Speichern und Links', () => {
  require('../web/scoring.js');
  const SM = globalThis.StayMatch;
  const norm = { party: 0.9, food: 1 }, base = { name: 'A', type: 'foodie', w: { party: 0, food: 1 } }, soft = { ...base, soft: ['party'] };
  const a = SM.groupScore(norm, [base]).total, b = SM.groupScore(norm, [soft]).total;
  assert.equal(a - b, 15);
  assert.deepEqual(SM.vetoes(norm, [soft]), []);
  assert.equal(SM.breakdown(norm, soft.w, soft).reduce((x, p) => x + p.pts, 0), b);
  assert.deepEqual(SM.cleanPerson({ name: 'A', type: 'chill', veto: ['party'], soft: ['party', 'shop', 'bogus'] }).soft, ['shop']);
  for (const times of [undefined, 2]) {
    const s = SM.shareDecode(SM.shareEncode({ people: [{ name: 'A', type: 'chill', soft: ['shop'], times }], fairness: 0.6, wishes: [] }));
    assert.deepEqual([s.people[0].soft, s.people[0].times], [['shop'], times]);
  }
  require('../web/gruppe.js');
  const G = globalThis.StayMatchGroup;
  assert.deepEqual(G.decodePerson(G.encodePerson({ name: 'A', type: 'chill', soft: ['shop'] })).soft, ['shop']);
});

test('R6-299: per „Nie“ ausgeschlossene Viertel lassen sich mit Grund zeigen', dom, async () => {
  const w = boot([{ name: 'Lena', type: 'sights', veto: ['party'] }]);
  const $ = id => w.document.getElementById(id);
  await search(w, 'Wien');
  assert.equal($('exclWrap').hidden, false);
  assert.ok(+$('exclCount').textContent > 0);
  assert.equal($('excluded').hidden, true);
  const card = $('results').querySelector('article');
  $('showExcl').checked = true; $('showExcl').dispatchEvent(new w.Event('change'));
  assert.equal($('results').querySelector('article'), card, 'Karten werden nicht neu gebaut');
  assert.equal($('excluded').hidden, false);
  assert.match($('excluded').querySelector('li').textContent, /Lena: nie Party/);
  assert.ok($('excluded').querySelectorAll('li').length <= 8);
});

test('R6-300: Cafés zählen bis 400 m, Sehenswertes bis 1500 m; Anzahlen bleiben im Umkreis', () => {
  require('../web/scoring.js');
  const SM = globalThis.StayMatch, at = (m, cat, amenity) => ({ lat: 48.2 + m / 111320, lon: 16.37, cat, tags: { amenity } });
  const run = pois => SM.scoreAreas([{ lat: 48.2, lon: 16.37 }], pois, 800)[0];
  assert.equal(run([at(600, 'chill', 'cafe')]).sums.chill, 0);
  assert.equal(run([at(600, 'chill', 'cafe')]).counts.chill, 1);
  assert.ok(run([at(600, 'chill')]).sums.chill > 0, 'Park zählt im ganzen Umkreis');
  assert.ok(run([at(100, 'chill', 'cafe')]).sums.chill > run([at(350, 'chill', 'cafe')]).sums.chill);
  const s = run([at(1300, 'sights')]);
  assert.ok(s.sums.sights > 0);
  assert.equal(s.counts.sights, 0);
  assert.equal(run([at(1600, 'sights')]).sums.sights, 0);
});

test('R6-301: Bidi- und Steuerzeichen fallen beim Einlesen weg, ZWJ/ZWNJ bleiben', () => {
  require('../web/scoring.js');
  const SM = globalThis.StayMatch, C = require('../shared/core.js'), bad = '\u202Eder\u2066\u0007 Ort\u200F';
  assert.equal(C.rowsToTags(['name'], [[bad]])[0].name, 'der Ort');
  assert.equal(C.cleanText('می\u200Cشود 👨\u200D👩'), 'می\u200Cشود 👨\u200D👩');
  assert.equal(C.geoFromNominatim({ lat: '1', lon: '2', display_name: bad + ', Land' }).name, 'der Ort');
  assert.equal(SM.cleanPerson({ name: bad }).name, 'der Ort');
  assert.equal(SM.parsePlaces(JSON.stringify({ type: 'Point', coordinates: [2, 1] })).length, 1);
  assert.equal(SM.parsePlaces(JSON.stringify([{ type: 'Point', coordinates: [2, 1], properties: { name: bad } }]))[0].name, 'der Ort');
  assert.equal(SM.placeChoices([{ lat: '1', lon: '2', boundingbox: [], display_name: bad + ', X' }])[0].display_name, 'der Ort, X');
  assert.ok(Object.hasOwn(SM.cleanVotes({ [bad]: ['A@48.2000'] }), 'der Ort'));
});

test('R6-302: Formularspalte klebt nur am Desktop und scrollt selbst', () => {
  assert.match(read('web/app.html'), /@media \(min-width:901px\) \{ form#f \{ position:sticky; top:72px; max-height:calc\(100vh - 88px\); overflow:auto;/);
});

test('R6-303: Balkenbeschriftung wächst mit dem längsten Namen', () => {
  assert.match(read('web/app.html'), /\.mini div \{ display:grid; grid-template-columns:minmax\(9\.5em, max-content\) minmax\(40px, 1fr\);/);
});

test('R6-304: Airbnb-Suchausschnitt springt zur Karte unter Maus oder Fokus', dom, async () => {
  const boxes = [];
  // Leaflet-Attrappe: jede Methode gibt wieder die Attrappe zurück, das Rechteck merkt sich Lage und Hinweis
  const any = () => new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any(), apply: () => any(), construct: () => any() });
  const rect = bounds => { const o = { bounds, tip: '', bindTooltip(x) { o.tip = x; return o; }, setBounds(b) { o.bounds = b; return o; }, setTooltipContent(x) { o.tip = x; return o; }, addTo: () => o, remove() {} }; boxes.push(o); return o; };
  const L = new Proxy({ rectangle: rect }, { get: (o, k) => o[k] || any() });
  const w = bootApp({ storage: { sm_people: two }, fetch: withCols, beforeScripts: win => { win.L = L; } });
  await search(w, 'Wien');
  const box = () => boxes.filter(b => b.tip).at(-1), card = w.document.getElementById('area-2');
  const first = String(box().bounds);
  card.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  assert.match(box().tip, /Platz 3$/);
  assert.notEqual(String(box().bounds), first);
  card.dispatchEvent(new w.MouseEvent('mouseout', { bubbles: true }));
  assert.equal(String(box().bounds), first);
  card.focus();
  assert.match(box().tip, /Platz 3$/);
});
