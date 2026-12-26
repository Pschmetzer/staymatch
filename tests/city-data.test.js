// Städtedaten: Zeilen dekodieren, Viertel erkennen (nur PLACE_TYPES), Overpass-CSV zerlegen
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const dataDir = path.join(__dirname, '..', 'web', 'data');

test('isArea: nur suburb/neighbourhood/quarter mit Namen sind Viertel', () => {
  for (const place of C.PLACE_TYPES) assert.equal(C.isArea({ place, name: 'X' }), true, place);
  for (const place of ['square', 'islet', 'island', 'farm', 'plot', 'locality', 'isolated_dwelling', 'city'])
    assert.equal(C.isArea({ place, name: 'X' }), false, place);
  assert.equal(C.isArea({ place: 'quarter' }), false, 'ohne Namen kein Viertel');
  assert.equal(C.isArea(null), false);
});

test('splitRows: Platz mit tourism=attraction ist Sehenswürdigkeit, kein Viertel', () => {
  const tags = C.rowsToTags(C.FIELDS, [
    ['52.37', '4.89', 'square', 'Dam', '', '', 'attraction', '', '', '', '', '', 'Q123'],
    ['52.36', '4.88', 'quarter', 'Jordaan', '', '', '', '', '', '', '', '', ''],
    ['52.36', '4.88', 'quarter', 'Jordaan', '', '', '', '', '', '', '', '', ''], // doppelt in 1500 m
    ['52.35', '4.90', 'islet', 'Inselchen', '', '', '', '', '', '', '', '', ''], // kein Tag → weder Viertel noch Ort
    ['52.36', '4.89', '', 'Café X', 'cafe', '', '', '', '', '', '', '', ''],
  ]);
  const { areas, raw } = C.splitRows(tags, SM.categoriesOf);
  assert.deepEqual(areas.map(a => a.name), ['Jordaan']);
  assert.deepEqual(raw.map(p => [p.name, p.cat]), [['Dam', 'sights'], ['Café X', 'chill']]);
});

test('rowsToTags: leere Zellen und null fallen weg, Zahlen bleiben', () => {
  assert.deepEqual(C.rowsToTags(['lat', 'lon', 'name', 'wikidata'], [[1.5, 2, '', 1], [3, 4, null, '']]), [{ lat: 1.5, lon: 2, wikidata: 1 }, { lat: 3, lon: 4 }]);
});

test('parseOverpassCsv: Kopfzeile weg, „|“ im Namen verwirft die Zeile und wird gezählt', () => {
  const head = '@lat|@lon|' + C.FIELDS.slice(2).join('|');
  const ok = ['41.9', '12.5', '', 'Bar A', 'bar', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''].join('|');
  const bad = ['41.9', '12.5', '', 'Bar | B', 'bar', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''].join('|');
  const r = C.parseOverpassCsv([head, ok, bad, ''].join('\n'));
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0][3], 'Bar A');
  assert.equal(r.dropped, 1);
});

test('autoRadius: wie die App immer RADIUS.area (800 m), nie die alten 1200 m', () => {
  const t = n => Array.from({ length: n }, () => ({ cat: 'transit' }));
  for (const n of [0, 59, 60, 600]) assert.equal(C.autoRadius(t(n)), C.RADIUS.area);
});

test('nominatimUrl: limit einstellbar, Standard 1', () => {
  assert.match(C.nominatimUrl('Rom'), /limit=1&/);
  assert.match(C.nominatimUrl('Rom', 'de', 5), /limit=5&accept-language=de&/);
});

test('parseOverpassCsv: CSV-Anführungszeichen von Overpass werden entfernt', () => {
  const head = '@lat|@lon|' + C.FIELDS.slice(2).join('|');
  const q = ['41.9', '12.5', '', '"Café ""De Amstel"""', 'cafe', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''].join('|');
  assert.equal(C.parseOverpassCsv(head + '\n' + q).rows[0][3], 'Café "De Amstel"');
  assert.equal(C.unquoteCsv('"Amstelveen, Busstation"'), 'Amstelveen, Busstation');
  assert.equal(C.unquoteCsv('Bar'), 'Bar');
});

test('normalizeRows: place nur für Viertel, Namen sauber, Rundung, bbox, wikidata-Merker, leere Zeilen weg', async () => {
  const D = await import('../scripts/city-data.mjs');
  const F = C.FIELDS, row = (o) => F.map(f => (f in o ? o[f] : ''));
  const bbox = [41.8, 12.4, 42.0, 12.6];
  const { rows, stats } = D.normalizeRows(F, [
    row({ lat: 41.900001, lon: 12.500004, place: 'square', name: 'Piazza Navona', tourism: 'attraction', wikidata: 'Q1' }),
    row({ lat: 41.9, lon: 12.5, place: 'quarter', name: '  Parione   Rione ' }),
    row({ lat: 41.9, lon: 12.5, place: 'islet', name: 'Isola' }), // ohne Kategorie → weg
    row({ lat: 43.0, lon: 12.5, amenity: 'bar', name: 'Weit weg' }), // außerhalb → weg
    row({ lat: 41.95, lon: 12.45, amenity: 'bench', name: 'Parkbank' }), // keine Kategorie → weg
    row({ lat: 41.8, lon: 12.39, amenity: 'bar', name: 'Am Rand' }), // innerhalb der Toleranz
  ], bbox);
  const iP = F.indexOf('place'), iN = F.indexOf('name'), iW = F.indexOf('wikidata');
  assert.equal(rows.length, 3);
  const navona = rows.find(r => r[iN] === 'Piazza Navona');
  assert.equal(navona[iP], '', 'Platz verliert place, bleibt als Sehenswürdigkeit');
  assert.equal(navona[iW], 1);
  assert.deepEqual(navona.slice(0, 2), [41.9, 12.5]);
  assert.ok(rows.some(r => r[iN] === 'Parione Rione' && r[iP] === 'quarter'));
  assert.equal(stats.outside, 1);
  assert.equal(stats.placeCleared, 2);
});

test('buildCity + serialize: Pflichtfelder, eine Zeile pro Datensatz, wiederholbar', async () => {
  const D = await import('../scripts/city-data.mjs');
  const F = C.FIELDS, row = (o) => F.map(f => (f in o ? o[f] : ''));
  const rows = [row({ lat: 41.9, lon: 12.5, amenity: 'bar', name: 'B' }), row({ lat: 41.91, lon: 12.51, place: 'quarter', name: 'Q' })];
  const meta = { t: 1.8e12, city: 'Rom', center: [41.89331, 12.48293], bbox: [41.818320299999996, 12.38, 41.97, 12.58], queryHash: D.queryHash() };
  const { data } = D.buildCity(meta, F, rows);
  assert.equal(data.v, D.VERSION);
  assert.equal(data.license, 'ODbL-1.0');
  assert.deepEqual(data.bbox, [41.81832, 12.38, 41.97, 12.58]);
  assert.deepEqual(data.center, [41.89331, 12.48293]);
  const text = D.serialize(data);
  assert.deepEqual(D.expand(JSON.parse(text)), data);
  assert.equal(text.split('\n').length, data.fields.length + 3, 'Kopf, je Spalte eine Textzeile, Ende');
  assert.equal(D.serialize(D.buildCity(data, data.fields, data.rows).data), text, 'zweimal aufbereiten ändert nichts');
});

// R6-305: spaltenweise Ablage mit Wörterbuch; Leser bekommen dieselben Tags wie aus dem Zeilenformat
test('Format 2: Spalten, Codes und Koordinaten-Differenzen ergeben dieselben Zeilen und Tags', async () => {
  const D = await import('../scripts/city-data.mjs');
  const F = ['lat', 'lon', 'name', 'amenity', 'wikidata'];
  const rows = [[41.9, 12.5, 'A', 'bar', 1], [-33.86785, -0.00001, '', 'restaurant', ''], [41.91234, 12.5, 'C', 'bar', ''], [0, 0, '', '', '']];
  const file = JSON.parse(D.serialize({ v: D.VERSION, fields: F, rows }));
  assert.deepEqual(file.dict, { amenity: ['bar', 'restaurant'] });
  assert.deepEqual(file.cols.amenity, [1, 2, 1, 0]);
  assert.deepEqual(C.fileRows(file), rows);
  assert.deepEqual(C.fileTags(file), C.rowsToTags(F, rows));
  assert.deepEqual(C.fileTags({ fields: F, rows }), C.rowsToTags(F, rows), 'Zeilenformat bleibt lesbar');
  assert.throws(() => C.fileTags({ ...file, cols: { ...file.cols, name: [0] } }), /Spalte unvollständig/);
});

test('Format 2: unbekannter Code ist ein Fehler, kein leeres Feld', () => {
  const d = { fields: ['shop'], dict: { shop: ['bakery'] }, cols: { shop: [2] } };
  assert.throws(() => require('../web/core.js').fileTags(d), /Unbekannter Code/);
});

test('centreFor: beidseitig beschnittene Achse → Mitte der bbox, sonst Nominatim', async () => {
  const D = await import('../scripts/city-data.mjs');
  const h = C.BBOX_HALF, lat = 47.5, hl = h / Math.cos(lat * Math.PI / 180);
  assert.deepEqual(D.centreFor([lat - h, 19 - hl, lat + h, 19 + hl], [47.48, 19.14]).map(x => +x.toFixed(4)), [47.5, 19]);
  assert.deepEqual(D.centreFor([38.69, -9.23, 38.78, -9.09], [38.7077, -9.1366]), [38.7077, -9.1366]);
});

test('Stadtseiten: kein Platz/keine Insel in den Top-5-Listen', async () => {
  const { rankCity } = await import('../scripts/build-city-pages.mjs');
  for (const f of fs.readdirSync(dataDir).filter(f => f.endsWith('.json') && f !== 'index.json')) {
    const d = (await import('../scripts/city-data.mjs')).expand(JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')));
    const iP = d.fields.indexOf('place'), iN = d.fields.indexOf('name');
    const areaNames = new Set(d.rows.filter(r => C.PLACE_TYPES.includes(r[iP])).map(r => r[iN]));
    for (const list of Object.values(rankCity(d).top)) for (const { a } of list)
      assert.ok(areaNames.has(a.name), `${f}: „${a.name}“ ist kein Viertel laut PLACE_TYPES`);
  }
});

test('Stadtseiten: Top-5 wie in der App (genug Orte, Zentrumsnähe, Mindestabstand, mehrere Gebiete)', async () => {
  const { rankCity } = await import('../scripts/build-city-pages.mjs');
  for (const f of fs.readdirSync(dataDir).filter(f => f.endsWith('.json') && f !== 'index.json')) {
    const d = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
    const r = rankCity(d), minDist = Math.max(C.RADIUS.diverse, r.radius * 1.5);
    assert.equal(r.radius, C.RADIUS.area, 'Umkreis wie die App, nicht autoRadius');
    for (const [key, list] of Object.entries(r.top)) {
      assert.ok(list.length >= 3, `${f} ${key}: nur ${list.length} Einträge`);
      for (const { a } of list) {
        assert.ok(Object.values(a.counts).reduce((x, y) => x + y, 0) >= 10, `${f}: „${a.name}“ hat weniger als 10 Orte`);
        assert.ok(a.centerDist <= 6000, `${f}: „${a.name}“ ${a.centerDist} m vom Zentrum`);
      }
      for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++)
        assert.ok(SM.distM(list[i].a, list[j].a) >= minDist, `${f} ${key}: „${list[i].a.name}“ und „${list[j].a.name}“ zu nah`);
    }
  }
});

test('Stadtseiten: Canonical, hreflang, JSON-LD, og-Tags, CTA mit Stadt, Sprungmarken, Quelle', async () => {
  const B = await import('../scripts/build-city-pages.mjs');
  const d = JSON.parse(fs.readFileSync(path.join(dataDir, 'berlin.json'), 'utf8'));
  const html = B.renderPage('berlin.json', d, { cities: [{ slug: 'berlin', name: 'Berlin' }, { slug: 'rom', name: 'Rom' }] });
  assert.match(html, /<title>Wo übernachten in Berlin\?/);
  assert.match(html, /hreflang="de" href="https:\/\/staymatch\.pro\/staedte\/berlin"/);
  assert.match(html, /property="og:image" content="https:\/\/staymatch\.pro\/media\/staedte\/berlin\.webp"/);
  assert.match(html, /name="twitter:card"/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const types = ld['@graph'].map(x => x['@type']);
  assert.ok(types.includes('BreadcrumbList') && types.filter(t => t === 'ItemList').length === 5);
  assert.match(html, /href="\/app\?c=Berlin"/);
  assert.ok((html.match(/href="\/app\?c=Berlin"/g) || []).length >= 3, 'CTA oben, unten und als Leiste');
  assert.match(html, /href="\/staedte\/rom"/);
  assert.ok(!html.includes('href="/staedte/berlin"'), 'keine Selbstverlinkung');
  assert.match(html, /id="daten"[\s\S]*abgerufen am \d\d\.\d\d\.\d{4}/);
  assert.match(html, /bis zu|ne_lat=/, 'Airbnb-Link mit Kartenausschnitt');
  assert.ok(!html.includes('Restaurants und Cafés'), 'Text passt zur Kategorie food');
});

test('Sitemap: lastmod der Stadtseiten = Datenstand', async () => {
  const B = await import('../scripts/build-city-pages.mjs');
  const xml = B.renderSitemap([{ slug: 'rom', date: '2026-11-13' }]);
  assert.match(xml, /<loc>https:\/\/staymatch\.pro\/staedte\/rom<\/loc><lastmod>2026-11-13<\/lastmod>/);
});

test('Vorabladen: Tab-Trenner, Namen mit „|“ bleiben erhalten', async () => {
  const D = await import('../scripts/city-data.mjs');
  const q = D.overpassQueryTab([52.4, 13.3, 52.6, 13.5]);
  assert.ok(q.includes(';true;"\t")') && !q.includes(';true;"|")'));
  const row = C.FIELDS.map((f, i) => (f === 'name' ? 'Bar | Café' : String(i))).join('\t');
  const { rows, dropped } = D.parseOverpassTsv(`@lat\t@lon\n${row}\nzu\tkurz\n`);
  assert.equal(rows.length, 1); assert.equal(dropped, 1);
  assert.equal(rows[0][C.FIELDS.indexOf('name')], 'Bar | Café');
});

// R6-285: Zeilenenden und leere Felder
test('parseOverpassCsv: \\r\\n hängt kein \\r an das letzte Feld, leere Zeilen zählen nicht als verworfen', () => {
  const head = '@lat|@lon|' + C.FIELDS.slice(2).join('|');
  const row = C.FIELDS.map((f, i) => 'w' + i).join('|');
  const r = C.parseOverpassCsv([head, row, row, ''].join('\r\n'));
  assert.equal(r.dropped, 0);
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0][C.FIELDS.length - 1], 'w' + (C.FIELDS.length - 1));
});

test('parseOverpassCsv: leere Felder bleiben an ihrer Stelle und fallen erst in rowsToTags weg', () => {
  const head = '@lat|@lon|' + C.FIELDS.slice(2).join('|');
  const cells = C.FIELDS.map(f => f === 'lat' ? '50.1' : f === 'lon' ? '14.4' : '');
  const r = C.parseOverpassCsv(head + '\n' + cells.join('|') + '\n');
  assert.equal(r.dropped, 0);
  assert.equal(r.rows[0].length, C.FIELDS.length);
  assert.deepEqual(C.rowsToTags(C.FIELDS, r.rows), [{ lat: '50.1', lon: '14.4' }]);
});

test('parseOverpassCsv: nur die Kopfzeile oder nichts ergibt keine Zeilen', () => {
  for (const text of ['', '@lat|@lon', '@lat|@lon\r\n']) assert.deepEqual(C.parseOverpassCsv(text), { rows: [], dropped: 0 });
});

test('Gleicher Inhalt behält den alten Zeitstempel, Änderungen und alte Stände nicht (R6-434)', async () => {
  const D = await import('../scripts/city-data.mjs');
  const F = ['lat', 'lon', 'name', 'place'];
  const day = 864e5, now = Date.parse('2026-06-01');
  const d = { v: D.VERSION, t: now - 10 * day, city: 'X', fields: F, source: 'a', ms: 5, rows: [['1.00000', '2.00000', 'A', 'suburb']].map((r) => [1, 2, r[2], r[3]]) };
  const oldText = D.serialize(d);
  const fresh = { ...d, t: now, source: 'b', ms: 9 };
  assert.equal(D.serializeKeepingStamp(fresh, oldText, now), oldText);
  assert.equal(D.serializeKeepingStamp({ ...fresh, rows: [[1, 2, 'B', 'suburb']] }, oldText, now), D.serialize({ ...fresh, rows: [[1, 2, 'B', 'suburb']] }));
  assert.equal(D.serializeKeepingStamp(fresh, oldText, now + D.STAMP_DAYS * day), D.serialize(fresh), 'alter Stand wird neu gestempelt');
  assert.equal(D.serializeKeepingStamp(fresh, '', now), D.serialize(fresh), 'neue Stadt');
});
