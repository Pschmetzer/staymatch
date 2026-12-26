// Rund um die Reise (I-246, I-257 bis I-265): Rechnungen und Panel aus web/app-reise.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, search, hasDom, web } = require('./helpers/app-dom.js');
const T = require('../web/app-reise.js');

const boot = opt => { const w = bootApp(opt); w.eval(fs.readFileSync(path.join(web, 'app-reise.js'), 'utf8') + '\n//# sourceURL=app-reise.js'); return w; };
const dom = { skip: !hasDom && 'jsdom fehlt' };

test('Countdown: vor, während und nach der Reise', () => {
  assert.deepEqual(T.countdown('2027-03-10', '2027-03-14', '2027-03-01'), { phase: 'before', days: 9 });
  assert.deepEqual(T.countdown('2027-03-10', '2027-03-14', '2027-03-10'), { phase: 'during', days: 4 });
  assert.deepEqual(T.countdown('2027-03-10', '2027-03-14', '2027-03-15'), { phase: 'after', days: 1 });
  assert.equal(T.countdown('', '2027-03-14', '2027-03-01'), null);
});

test('Panel: erst mit Ergebnissen sichtbar, zählt die Tage bis zur Stadt', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  assert.equal($('reise').hidden, true);
  await search(w, 'Lissabon');
  assert.equal($('reise').hidden, false);
  assert.match($('rCount').textContent, /Noch 2[78] Tage bis Lissa?b/);
});

test('Tickets: nur bekannte, besuchbare Sehenswürdigkeiten; Links ohne Partner-Kennung', () => {
  const c = { lat: 0, lon: 0 };
  const p = (name, tags, lat = 0) => ({ name, lat, lon: 0, tags });
  const top = T.topSights([p('Weit', { tourism: 'museum', wikidata: 'Q1' }, 0.02), p('Nah', { historic: 'castle', wikidata: 'Q2' }), p('Nah', { tourism: 'museum', wikidata: 'Q2' }),
    p('Denkmal', { historic: 'memorial', wikidata: 'Q3' }), p('Unbekannt', { tourism: 'museum' })], c);
  assert.deepEqual(top.map(x => x.name), ['Nah', 'Weit']);
  assert.equal(T.ticketLinks('A & B').gyg, 'https://www.getyourguide.com/s/?q=A%20%26%20B');
  assert.equal(new URL(T.ticketLinks('x').viator).search, '?text=x');
});

test('Tickets im Panel: Liste mit beiden Anbietern', dom, async () => {
  const w = boot();
  await search(w, 'Lissabon');
  const a = [...w.document.querySelectorAll('#rTickets a')];
  assert.ok(a.length >= 10);
  assert.ok(a.every(x => /^https:\/\/www\.(getyourguide|viator)\.com\//.test(x.href) && x.rel === 'noopener noreferrer'));
});

test('Regenplan: nur Orte mit Dach, nach Nähe und mit Höchstentfernung', () => {
  const p = (name, tags, lat) => ({ name, lat, lon: 0, tags });
  const plan = T.rainPlan([p('Park', { leisure: 'park' }, 0), p('Museum fern', { tourism: 'museum' }, 0.015), p('Museum nah', { tourism: 'museum' }, 0.001), p('Zu weit', { amenity: 'cinema' }, 0.1)], { lat: 0, lon: 0 });
  assert.deepEqual(plan.map(g => g.kind), ['museum']);
  assert.deepEqual(plan[0].places.map(x => x.name), ['Museum nah', 'Museum fern']);
});

test('Ausgangspunkt: Wechsel im Auswahlfeld rechnet die Orte neu', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await search(w, 'Lissabon');
  assert.ok($('rFrom').options.length >= 3);
  const before = $('rRain').querySelector('.body').textContent;
  $('rFrom').selectedIndex = 2;
  $('rFrom').dispatchEvent(new w.Event('change'));
  assert.notEqual($('rRain').querySelector('.body').textContent, before);
});

test('Sonnenuntergang: passt zu bekannten Werten auf wenige Minuten; Zeitzone je Stadt', () => {
  const min = d => d.getUTCHours() * 60 + d.getUTCMinutes();
  assert.ok(Math.abs(min(T.sunset(52.52, 13.405, '2027-06-21')) - (19 * 60 + 33)) <= 4); // Berlin 21:33 MESZ
  assert.ok(Math.abs(min(T.sunset(38.72, -9.14, '2027-12-21')) - (17 * 60 + 18)) <= 4); // Lissabon 17:18 WET
  assert.equal(T.sunset(78, 15, '2027-06-21'), null);
  assert.equal(T.timeZone('Málaga, Spanien'), 'Europe/Madrid');
  assert.equal(T.timeZone('Tokio'), null);
});

test('Sonnenuntergang und Fotospots im Panel', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await search(w, 'Lissabon');
  assert.match($('rSun').textContent, /geht die Sonne um \d\d:\d\d unter/);
  assert.ok($('rPhoto').querySelectorAll('a[href^="https://www.openstreetmap.org/"]').length > 0);
});

test('Fotospots: Aussichtspunkte vor Kunstwerken, ohne namenlose Kunst', () => {
  const p = (name, tourism, lat) => ({ name, lat, lon: 0, tags: { tourism } });
  const g = T.photoSpots([p('Mural', 'artwork', 0.001), p(undefined, 'artwork', 0), p('Miradouro', 'viewpoint', 0.002)], { lat: 0, lon: 0 });
  assert.deepEqual(g.map(x => [x.kind, x.places.map(y => y.name)]), [['viewpoint', ['Miradouro']], ['artwork', ['Mural']]]);
});

const overpass = elements => async (u) => (/overpass/.test(u) ? { ok: true, status: 200, json: async () => ({ elements }), text: async () => '' } : undefined);

test('Strände: keine Abfrage ohne Klick, dann nach Entfernung mit Link zur Wasserqualität', dom, async () => {
  const w = boot({ fetch: overpass([{ type: 'way', center: { lat: 38.69, lon: -9.42 }, tags: { name: 'Praia Fern', natural: 'beach' } }, { type: 'node', lat: 38.70, lon: -9.20, tags: { name: 'Praia <Nah>' } }]) });
  const $ = id => w.document.getElementById(id);
  await search(w, 'Lissabon');
  assert.equal(w.requests.filter(u => /overpass/.test(u)).length, 0);
  $('rBeach').querySelector('button').click();
  await until(() => $('rBeach').querySelectorAll('li').length === 2);
  assert.match($('rBeach').querySelector('li').textContent, /^Praia <Nah>/); // Name bleibt Text
  assert.ok($('rBeach').querySelector('a[href^="https://www.eea.europa.eu/"]'));
});

test('Tagesausflüge: zu nah und über 1 Stunde fällt weg, große Städte zuerst', () => {
  const p = (name, lat, tags) => ({ name, lat, lon: 0, tags });
  const r = T.dayTrips([p('Vorort', 0.05, { place: 'town' }), p('Klein', 0.2, { place: 'town', population: '5000' }), p('Groß', 0.3, { place: 'city', population: '90000' }),
    p('Zu weit', 0.6, { place: 'city', population: '900000' }), p('Burg', 0.15, { historic: 'castle' })], { lat: 0, lon: 0 });
  assert.deepEqual(r.towns.map(x => x.name), ['Groß', 'Klein']);
  assert.deepEqual(r.castles.map(x => x.name), ['Burg']);
  assert.ok(r.towns[0].min <= 60 && r.towns[0].min % 5 === 0);
});

test('Nahverkehr: 5 Leute, 4 Tage; Gruppenkarte, Mischen und Mehrtageskarte', () => {
  const f = { single: 2, day: 7, group: 20, groupSize: 5, multi: 25, multiDays: 4 };
  assert.deepEqual(T.fares(f, 5, 4, 4).map(x => [x.kind, x.total]), [['group', 80], ['multi', 125], ['day', 140], ['single', 160]]);
  assert.equal(T.fares({ day: 7, group: 20, groupSize: 5 }, 6, 1, 4).find(x => x.kind === 'group').total, 27);
  assert.equal(T.fares({ day: 7, multi: 18, multiDays: 3 }, 1, 4, 4)[0].total, 25);
  assert.deepEqual(T.fares({}, 5, 4, 4), []);
});

test('Nahverkehr im Panel: Preise eintragen, günstigstes zuerst, je Stadt gemerkt', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await search(w, 'Lissabon');
  $('fDay').value = '7'; $('fSingle').value = '2';
  $('fDay').dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.match($('fOut').querySelector('li').textContent, /Tageskarten/);
  assert.ok(Object.keys(w.localStorage).some(k => k.startsWith('sm_fares_')));
});

test('Verleih: Art je Eintrag, Abfrage rund um den Ausgangspunkt, Laden mit Verleih', dom, async () => {
  const w = boot({ fetch: overpass([{ lat: 38.71, lon: -9.14, tags: { amenity: 'bicycle_rental', name: 'Gira' } }, { lat: 38.72, lon: -9.14, tags: { shop: 'bicycle', name: 'Bici' } }]) });
  const $ = id => w.document.getElementById(id);
  await search(w, 'Lissabon');
  $('rRent').querySelector('button').click();
  await until(() => $('rRent').querySelectorAll('li').length === 2);
  assert.match($('rRent').textContent, /Leihräder: Gira/);
  assert.match($('rRent').textContent, /Fahrradladen mit Verleih: Bici/);
  assert.match(T.rentalQuery({ lat: 1, lon: 2 }), /around:1500,1\.0000,2\.0000/);
});

test('Einkaufsliste: Mengen nach Personen, Windeln nur mit Baby', () => {
  const of = (list, id) => list.find(x => x.id === id);
  assert.equal(of(T.shopping(4, 1, 0), 'water').count, 10);
  assert.equal(of(T.shopping(4, 1, 0), 'diapers'), undefined);
  assert.ok(of(T.shopping(2, 0, 1), 'diapers'));
});

test('Einkaufsliste im Panel: Haken bleiben gemerkt; Supermärkte erst nach Klick', dom, async () => {
  const w = boot({ fetch: overpass([{ lat: 38.71, lon: -9.14, tags: { shop: 'supermarket', name: 'Pingo' } }]) });
  const $ = id => w.document.getElementById(id);
  await search(w, 'Lissabon');
  const cb = $('rShop').querySelector('input[type=checkbox]');
  cb.checked = true; cb.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.deepEqual(JSON.parse(w.localStorage.getItem('sm_shop')), ['water']);
  $('rShop').querySelector('button').click();
  await until(() => /Pingo/.test($('rShop').textContent));
});
