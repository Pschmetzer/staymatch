// Läuft mit: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('Ort zählt in mehreren Kategorien (Park mit Sehenswürdigkeit)', () => {
  assert.deepEqual(SM.categoriesOf({ leisure: 'park', tourism: 'attraction' }).sort(), ['chill', 'sights']);
  assert.deepEqual(SM.categoriesOf({ amenity: 'bar' }), ['party']);
  assert.deepEqual(SM.categoriesOf({ shop: 'florist' }), []);
});

test('Gruppenwertung: schwächste Person zählt mit', () => {
  const norm = { party: 1, chill: 0, sights: 0, food: 0, transit: 0 };
  const party = { w: SM.PRESETS.party.w }, chill = { w: SM.PRESETS.chill.w };
  const solo = SM.groupScore(norm, [party, party]).total;
  const mixed = SM.groupScore(norm, [party, chill]).total;
  assert.ok(mixed < solo, 'Chill-Person drückt die Wertung in der Partymeile');
  assert.equal(SM.personScore(norm, chill.w), 0, 'nie unter 0');
});

test('pickDiverse: keine Nachbarn', () => {
  const a = { lat: 41.40, lon: 2.16 }, b = { lat: 41.4005, lon: 2.1605 }, c = { lat: 41.45, lon: 2.20 };
  assert.equal(SM.pickDiverse([a, b, c], 8, 1200).length, 2);
});

test('Airbnb-Link enthält Datum, Gäste und Kartenausschnitt', () => {
  const u = new URL(SM.airbnbUrl({ lat: 41.4, lon: 2.16, name: 'Gràcia', city: 'Barcelona', checkin: '2026-12-07', checkout: '2026-12-11', adults: 5, priceMaxNight: 500 }));
  for (const k of ['checkin', 'checkout', 'adults', 'price_max', 'ne_lat', 'sw_lng']) assert.ok(u.searchParams.has(k), k);
});

test('Entfernungsabfall: nahe Orte zählen mehr als ferne', () => {
  const near = { name: 'A', lat: 41.40, lon: 2.16 }, far = { name: 'B', lat: 41.40, lon: 2.16 };
  const pois = [{ lat: 41.40, lon: 2.16, cat: 'party' }];
  const areas = SM.scoreAreas([near, far], [{ lat: 41.4003, lon: 2.16, cat: 'party' }, { lat: 41.4, lon: 2.1695, cat: 'party' }], 800);
  // beide Gebiete identisch → gleiche Werte; ein weiter entfernter Ort zählt weniger als ein naher
  const a = SM.scoreAreas([{ lat: 41.40, lon: 2.16 }], [{ lat: 41.4003, lon: 2.16, cat: 'party' }], 800)[0];
  const b = SM.scoreAreas([{ lat: 41.40, lon: 2.16 }], [{ lat: 41.4065, lon: 2.16, cat: 'party' }], 800)[0];
  assert.ok(a.sums.party > b.sums.party);
  assert.equal(a.counts.party, 1);
  assert.equal(b.counts.party, 1, 'rohe Anzahl bleibt gleich');
  assert.equal(areas.length, 2); assert.ok(pois.length);
});

test('Erklärung: was fehlt oder stört', () => {
  const norm = { party: 0.9, chill: 0.1, sights: 0.5, food: 0.5, transit: 0.5 };
  const counts = { party: 90, chill: 2, sights: 10, food: 20, transit: 5 };
  const missing = SM.weakness(norm, counts, SM.PRESETS.nature.w);
  assert.equal(missing.kind, 'missing'); assert.match(missing.label, /Chill/);
  const toomuch = SM.weakness({ ...norm, chill: 1 }, counts, { party: -1, chill: 0.2 });
  assert.equal(toomuch.kind, 'toomuch'); assert.match(toomuch.label, /Barszene/);
});

test('Neue Typen existieren und haben alle Kategorien', () => {
  for (const k of ['party', 'chill', 'sights', 'foodie', 'family', 'nature']) {
    assert.ok(SM.PRESETS[k], k);
    for (const c of Object.keys(SM.CATEGORIES)) assert.equal(typeof SM.PRESETS[k].w[c], 'number', `${k}.${c}`);
  }
});

test('Runde-5-Presets: Gewichte für jede Kategorie, aus Text erkannt', () => {
  for (const k of ['romantic', 'nightowl', 'earlybird', 'backpacker']) assert.deepEqual(Object.keys(SM.PRESETS[k].w).sort(), Object.keys(SM.CATEGORIES).sort(), k);
  assert.deepEqual(SM.parseGroup('Ana Romantik, Ben Nachteule, Cem Frühaufsteher, Dia Backpacker').map(p => p.type), ['romantic', 'nightowl', 'earlybird', 'backpacker']);
});

// Eingefroren: so sieht die Abfrage aus (bei neuen Kategorien bewusst anpassen, dann Städte neu vorladen)
test('Overpass-Abfrage aus CATEGORIES ist gleich der eingefrorenen Abfrage', () => {
  const b = '41.3170,2.0770,41.4580,2.2280';
  const old = `[out:csv(::lat,::lon,place,name,amenity,leisure,tourism,historic,natural,railway,public_transport,shop,highway,playground,opening_hours,wheelchair,dog,"diet:vegan","diet:vegetarian",smoking,lgbtq,wikidata,religion,bells,aeroway,ref,admin_level,"name:de","name:en",fee,stars,website;true;"\t")][timeout:90];(
    nwr["place"~"^(suburb|neighbourhood|quarter|borough|square)$"](${b});
    relation["boundary"="administrative"]["admin_level"~"^(9|10)$"](${b});
    nwr["amenity"~"^(bar|pub|biergarten|cafe|restaurant|fast_food|marketplace|theatre|cinema|arts_centre|music_venue|casino|nightclub|pharmacy|atm|place_of_worship|library|university)$"](${b});
    nwr["leisure"~"^(park|garden|spa|bathing_place|beach_resort|fitness_centre|sports_centre|playground|golf_course)$"](${b});
    nwr["tourism"~"^(attraction|museum|viewpoint|gallery|zoo|theme_park|artwork|hostel|apartment|guest_house|hotel)$"](${b});
    nwr["historic"~"^(monument|castle|memorial|ruins|palace)$"](${b});
    nwr["natural"="beach"](${b});
    node["railway"~"^(station|subway_entrance|tram_stop|halt|funicular)$"](${b});
    node["public_transport"="station"](${b});
    nwr["shop"~"^(mall|department_store|jewelry|fashion|boutique|supermarket|convenience|kiosk|bakery|laundry)$"](${b});
    nwr["highway"="pedestrian"](${b});
    nwr["playground"~"^(splash_pad|water)$"](${b});
    nwr["amenity"="place_of_worship"]["wikidata"](${b});
    nwr["amenity"="parking"]["parking"~"^(multi-storey|underground)$"]["access"!~"^(private|no)$"](${b});
    node["highway"="motorway_junction"](41.2670,2.0070,41.5080,2.2980);
    way["aeroway"="runway"](41.2170,1.9370,41.5580,2.3680);
  );out center qt;`;
  assert.equal(C.overpassQuery([41.317, 2.077, 41.458, 2.228]), old);
  assert.deepEqual(C.FIELDS, ['lat', 'lon', 'place', 'name', 'amenity', 'leisure', 'tourism', 'historic', 'natural', 'railway', 'public_transport', 'shop', 'highway', 'playground', 'opening_hours', 'wheelchair', 'dog', 'diet:vegan', 'diet:vegetarian', 'smoking', 'lgbtq', 'wikidata', 'religion', 'bells', 'aeroway', 'ref', 'admin_level', 'name:de', 'name:en', 'fee', 'stars', 'website']);
});

test('Nominatim-URL wie vorher (Web-App ohne, Prefetch mit accept-language)', () => {
  assert.equal(C.nominatimUrl('Lissabon Zentrum'), 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=Lissabon%20Zentrum');
  assert.equal(C.nominatimUrl('Lissabon Zentrum', 'de'), 'https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=de&q=Lissabon%20Zentrum');
});

test('Bbox wird um das Zentrum begrenzt', () => {
  const g = C.geoFromNominatim({ lat: '41.38', lon: '2.17', boundingbox: ['41.0', '41.9', '1.8', '2.6'], display_name: 'Barcelona, Katalonien, Spanien' });
  assert.equal(g.name, 'Barcelona');
  assert.ok(Math.abs(g.bbox[0] - (41.38 - C.BBOX_HALF)) < 1e-9 && Math.abs(g.bbox[2] - (41.38 + C.BBOX_HALF)) < 1e-9);
  assert.ok(g.bbox[1] > 1.8 && g.bbox[3] < 2.6);
});

test('Zwei Normalisierungen: norm entfernt Satzzeichen, normCity nicht', () => {
  assert.equal(C.norm('Gràcia-Nord'), 'gracia nord');
  assert.equal(C.normCity(' Saint-Denis '), 'saint-denis');
  assert.equal(C.normCity('Kraków'), 'krakow');
});

test('Domainlisten passen zu manifest.json', () => {
  const m = require('../extension/manifest.json');
  assert.deepEqual(m.content_scripts[0].matches, C.AIRBNB_DOMAINS.map(d => `https://www.${d}/*`));
  assert.deepEqual(m.content_scripts[1].matches, C.STAYMATCH_ORIGINS.map(o => `${o}/*`));
  assert.ok(C.APP_URL.startsWith(C.STAYMATCH_ORIGINS[0] + '/'));
  assert.equal(m.content_scripts[0].js[0], 'core.js');
});

test('Kopien in web/ und extension/ sind aktuell', () => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [require('node:path').join(__dirname, '../scripts/sync-core.mjs'), '--check'], { stdio: 'pipe' });
});

test('R7-478: Zeilennummern der Kopien passen zu shared/', () => {
  const read = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8').split('\n');
  const shared = read('shared/core.js');
  for (const f of ['web/core.js', 'extension/core.js']) {
    const copy = read(f);
    assert.equal(copy.length, shared.length, f);
    copy.forEach((line, i) => { if (i && line) assert.equal(line, shared[i], `${f}:${i + 1}`); });
  }
});

test('i18n: t() ersetzt Platzhalter, unbekannter Schlüssel bleibt', () => {
  const I = require('../shared/i18n.js');
  assert.equal(I.t('gibt.es.nicht'), 'gibt.es.nicht');
  I.DICT.de['x.test'] = '{n} Viertel';
  assert.equal(I.t('x.test', { n: 3 }), '3 Viertel');
  delete I.DICT.de['x.test'];
});

test('R6-374: „kiez“ wird großgeschrieben, richtige Kleinschreibung bleibt', () => {
  const C = require('../web/core.js');
  const tags = ['Reichenberger kiez', 'el Gòtic'].map((name, i) => ({ lat: 52 + i, lon: 13, place: 'neighbourhood', name }));
  assert.deepEqual(C.splitRows(tags, () => []).areas.map(a => a.name), ['Reichenberger Kiez', 'el Gòtic']);
});

test('sync-core: neue Datei in shared/ wird ohne Listenpflege kopiert und geprüft (R6-474)', (t) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { execFileSync, spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'sm-sync-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const d of ['shared', 'web', 'extension', 'scripts']) fs.mkdirSync(path.join(dir, d));
  const script = path.join(dir, 'scripts', 'sync-core.mjs');
  fs.copyFileSync(path.join(__dirname, '..', 'scripts', 'sync-core.mjs'), script);
  fs.writeFileSync(path.join(dir, 'shared', 'neu.js'), '// neu\n');
  // sync-core braucht außerdem die Gewichte samt Block in core.js und die Ferientabellen
  for (const f of ['core.js', 'weights.json']) fs.copyFileSync(path.join(__dirname, '..', 'shared', f), path.join(dir, 'shared', f));
  fs.mkdirSync(path.join(dir, 'web', 'data', 'ferien'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'shared', 'i18n.js'), '// i18n\n');
  assert.equal(spawnSync(process.execPath, [script, '--check']).status, 1);
  execFileSync(process.execPath, [script], { stdio: 'pipe' });
  for (const f of ['web/neu.js', 'extension/neu.js', 'extension/i18n.js']) assert.ok(fs.existsSync(path.join(dir, f)), f);
  assert.ok(!fs.existsSync(path.join(dir, 'web', 'i18n.js')));
  execFileSync(process.execPath, [script, '--check'], { stdio: 'pipe' });
});

test('IDEEN 540: jeder Tag jeder Kategorie steht in der Overpass-Abfrage', () => {
  const q = C.overpassQuery([1, 2, 3, 4]);
  const keys = C.OSM_KEYS.map(([k]) => k);
  for (const [name, cat] of Object.entries(C.CATEGORIES)) {
    for (const [k, v] of cat.tags) {
      assert.ok(keys.includes(k), `${name}: Schlüssel „${k}“ fehlt in OSM_KEYS`);
      assert.match(q, new RegExp(`\\["${k}"(="${v}"\\]|~"\\^\\([^"]*\\b${v}\\b)`), `${name}: ${k}=${v}`);
    }
  }
});