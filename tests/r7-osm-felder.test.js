// R7-712 bis R7-720: Werte aus zusätzlichen OpenStreetMap-Feldern (Rechnung in scoring.js, Anzeige in app-extra.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const AREA = { lat: 41.38, lon: 2.17 };
const poi = (tags, dLat = 0, dLon = 0) => ({ lat: AREA.lat + dLat, lon: AREA.lon + dLon, name: tags.name || '', tags });

test('R7-712: opening_hours liest die übliche Wochenform, alles andere ist unbekannt', () => {
  const w = SM.openingWeek('Mo-Fr 09:00-18:00; Sa 10:00-14:00; Su off');
  assert.deepEqual(w[0], [[540, 1080]]);
  assert.deepEqual(w[5], [[600, 840]]);
  assert.deepEqual(w[6], []);
  assert.deepEqual(SM.openingWeek('24/7')[6], [[0, 1440]]);
  assert.deepEqual(SM.openingWeek('18:00-02:00')[2], [[1080, 1560]]);
  assert.deepEqual(SM.openingWeek('Fr-Mo 10:00-12:00, 14:00-16:00; PH off')[0], [[600, 720], [840, 960]]);
  assert.deepEqual(SM.openingWeek('Mo-Fr 10:00-18:00, Sa 10:00-13:00')[5], [[600, 780]]);
  for (const x of ['', undefined, 'Apr-Oct: 10:00-18:00', 'by appointment', 'Mo[1] 10:00-12:00', 'sunrise-sunset']) assert.equal(SM.openingWeek(x), null, String(x));
});

test('R7-712: Sonntagsläden zählen nur Läden mit lesbaren Zeiten, je Ort einmal', () => {
  const shop = (h, i) => poi({ shop: 'bakery', opening_hours: h }, i * 1e-4);
  const a = shop('Mo-Su 08:00-14:00', 1);
  const r = SM.sundayShops(AREA, [a, a, shop('Mo-Sa 08:00-20:00', 2), shop('nach Lust', 3), poi({ amenity: 'bar', opening_hours: '24/7' }), shop('24/7', 500)]);
  assert.deepEqual(r, { open: 1, known: 2 });
});

test('R7-712: „||“ in opening_hours verwirft die Zeile nicht', () => {
  const head = '@lat\t@lon\t' + C.FIELDS.slice(2).join('\t');
  const row = C.FIELDS.map(f => f === 'lat' ? '41.3' : f === 'lon' ? '2.1' : f === 'opening_hours' ? 'Mo 10:00-12:00 || "nach Absprache"' : '').join('\t');
  const r = C.parseOverpassCsv(head + '\n' + row);
  assert.equal(r.dropped, 0);
  assert.equal(r.rows[0][C.FIELDS.indexOf('opening_hours')], 'Mo 10:00-12:00 || "nach Absprache"');
  assert.equal(C.parseOverpassCsv(head + '\n' + row.replace('41.3\t2.1\t', '41.3\t2.1\ta\tb\t')).dropped, 1);
});

test('R7-713: Markt mit Öffnungstag im Zeitraum, sonst geschlossen oder unbekannt', () => {
  const m = (h, dLat, name) => poi({ amenity: 'marketplace', name, ...(h ? { opening_hours: h } : {}) }, dLat);
  const pois = [m('Tu 08:00-14:00', 0.001, 'Nah'), m('Sa 08:00-14:00', 0.003, 'Fern')];
  const r = SM.marketDay(AREA, pois, 800, '2026-05-08', '2026-05-10'); // Fr bis So
  assert.equal(r.name, 'Fern'); assert.equal(r.day, 5);
  assert.deepEqual(SM.marketDay(AREA, pois, 800, '2026-05-06', '2026-05-07'), { closed: true });
  assert.equal(SM.marketDay(AREA, [...pois, m('', 0.002, 'Ohne')], 800, '2026-05-06', '2026-05-07'), null);
  assert.equal(SM.marketDay(AREA, pois, 800, '', ''), null);
});

test('R7-714: Spät offen zählt Restaurants nach 22 Uhr, auch über Mitternacht', () => {
  const r = (h, i) => poi({ amenity: 'restaurant', opening_hours: h }, i * 1e-4);
  assert.deepEqual(SM.lateFood(AREA, [r('Mo-Su 12:00-22:00', 1), r('Mo-Sa 19:00-23:30', 2), r('18:00-01:00', 3), r('', 4), poi({ amenity: 'bar', opening_hours: '24/7' })]), { late: 2, known: 3 });
});

test('R7-715: Discounter am Namen, nur ganze Wörter und nur Supermärkte', () => {
  const s = (name, dLat) => poi({ shop: 'supermarket', name }, dLat);
  const r = SM.discounters(AREA, [s('Lidl', 0.002), s('Aldi Süd', 0.001), s('Diagonal Gourmet', 0.0005), s('Bonpreu', 0.003), poi({ shop: 'bakery', name: 'Penny' })]);
  assert.equal(r.name, 'Aldi Süd'); assert.equal(r.count, 2); assert.equal(r.total, 4);
  assert.equal(SM.discounters(AREA, [s('Bonpreu', 0.001)]), null);
});

test('R7-718: Fußgängerzonen kommen als Zusatzorte an und zählen je Name einmal', () => {
  const rows = [['pedestrian', 'Gasse', 41.3801], ['pedestrian', 'Gasse', 41.3802], ['pedestrian', 'Weit', 41.5], ['bus_stop', 'Halt', 41.38]].map(([highway, name, lat]) => ({ highway, name, lat: String(lat), lon: '2.17' }));
  const { extras, pois } = SM.buildData(rows);
  assert.equal(pois.length, 0);
  assert.deepEqual(SM.pedestrianStreets(AREA, extras, 800), ['Gasse']);
});

test('R7-720: Plätze werden abgefragt, sind keine Viertel und zählen je Name einmal', () => {
  assert.match(C.overpassQuery([1, 2, 3, 4]), /nwr\["place"~"\^\(suburb\|neighbourhood\|quarter\|borough\|square\)\$"\]/);
  const { areas, extras } = SM.buildData([{ place: 'square', name: 'Plaça Reial', lat: '41.3801', lon: '2.17' }]);
  assert.equal(areas.length, 0);
  assert.deepEqual(SM.squares(AREA, extras, 800), ['Plaça Reial']);
});

test('R7-720: Aufbereitung behält Plätze, sie zählen aber nicht als Viertel', async () => {
  const D = await import('../scripts/city-data.mjs');
  const row = o => C.FIELDS.map(f => o[f] ?? '');
  const { rows } = D.normalizeRows(C.FIELDS, [row({ lat: 41.38, lon: 2.17, place: 'square', name: 'Plaza' }), row({ lat: 41.38, lon: 2.17, place: 'islet', name: 'Insel' })], [41.3, 2.1, 41.5, 2.2]);
  assert.equal(rows.length, 1);
  assert.equal(D.summary({ fields: C.FIELDS, rows }).areas, 0);
});

test('R7-716: Sortierung „eigene Orte“ stellt Viertel mit mehr eigenen Orten nach oben', () => {
  const a = (name, own, total) => ({ name, own, group: { total } });
  assert.deepEqual(SM.sortAreas([a('A', 0, 90), a('B', 3, 50), a('C', 3, 60)], 'own').map(x => x.name), ['C', 'B', 'A']);
});

const { bootApp, until, search, hasDom, web } = require('./helpers/app-dom.js');
test('R7-716: die App bietet die Sortierung nur mit importierten Orten an', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  for (const places of [[], [{ lat: 48.2082, lon: 16.3738, name: 'Mein Café' }]]) {
    const w = bootApp({ storage: { sm_places: JSON.stringify(places) } });
    w.eval(require('node:fs').readFileSync(require('node:path').join(web, 'app-extra.js'), 'utf8'));
    await search(w, 'Wien');
    await until(() => w.document.querySelector('#sort option'));
    assert.equal(!!w.document.querySelector('#sort option[value="own"]'), places.length > 0);
  }
});

test('R7-712 bis R7-720: die neuen Zeilen stehen nach einer Live-Suche auf der Karte', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  const row = (lat, tags) => C.FIELDS.map(f => f === 'lat' ? lat : f === 'lon' ? 10 : tags[f] || '').join('\t');
  const rows = [];
  for (const [area, lat] of [['Nordviertel', 50.02], ['Südviertel', 49.98]]) {
    rows.push(row(lat, { place: 'suburb', name: area }));
    for (let i = 1; i <= 6; i++) {
      rows.push(row(lat + i * 0.0003, { shop: 'bakery', name: `${area} Bäcker ${i}`, opening_hours: 'Mo-Su 07:00-12:00' }));
      rows.push(row(lat - i * 0.0003, { amenity: 'restaurant', name: `${area} Lokal ${i}`, opening_hours: 'Mo-Su 12:00-23:00' }));
    }
    rows.push(row(lat + 0.001, { shop: 'supermarket', name: 'Lidl' }), row(lat - 0.001, { amenity: 'pharmacy', name: `${area} Apotheke` }));
    rows.push(row(lat + 0.0011, { amenity: 'marketplace', name: 'Markthalle', opening_hours: 'Sa 08:00-14:00' }));
    rows.push(row(lat + 0.0012, { highway: 'pedestrian', name: 'Gasse' }), row(lat + 0.0013, { place: 'square', name: 'Domplatz' }));
  }
  const csv = '@lat\t@lon\t' + C.FIELDS.slice(2).join('\t') + '\n' + rows.join('\n') + '\n';
  const hit = [{ lat: '50', lon: '10', boundingbox: ['49.95', '50.05', '9.95', '10.05'], display_name: 'Testhausen, Land', importance: 0.6 }];
  const w = bootApp({ fetch: async u => u.startsWith('https://nominatim.openstreetmap.org/') ? { ok: true, status: 200, json: async () => hit }
    : C.OVERPASS_SERVERS.includes(u) ? { ok: true, status: 200, text: async () => csv } : undefined });
  w.eval(require('node:fs').readFileSync(require('node:path').join(web, 'app-extra.js'), 'utf8'));
  w.document.getElementById('checkin').value = '2027-05-07'; // Fr bis So
  w.document.getElementById('checkout').value = '2027-05-09';
  await search(w, 'Testhausen');
  await until(() => w.document.querySelector('#area-0 .xcard'));
  const txt = w.document.querySelector('#area-0 .xcard').textContent;
  for (const re of [/Sonntags offen: 6 von 6 Läden/, /Samstag: Markt \d+ m \(Markthalle\)/, /Nach 22 Uhr offen: 6 von 6 Restaurants/, /Discounter \d+ m \(Lidl\), 1 von 1 Supermärkten/, /Fußgängerzonen im Umkreis: 1\./, /Plätze im Umkreis: 1 \(Domplatz\)/]) assert.match(txt, re);
  assert.equal(w.errors.length, 0, String(w.errors));
});
