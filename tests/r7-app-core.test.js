// Live-Städte (Nominatim + Overpass) laufen durch dieselben Kern-Helfer (shared/core.js) wie die vorab geladenen Städte.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core.js');
const { bootApp: boot, search, until, hasDom } = require('./helpers/app-dom.js');

// Fenster am Ende schließen: offene Staffel-Timer der Overpass-Abfrage (20/40 s) halten den Testlauf sonst auf
const wins = [];
const bootApp = o => { const w = boot(o); wins.push(w); return w; };
test.after(() => wins.forEach(w => w.close()));

const dom = { skip: !hasDom && 'jsdom fehlt (npm install in tests/)' };
const CITY = 'Testhausen';
const HIT = [{ lat: '50', lon: '10', boundingbox: ['49.95', '50.05', '9.95', '10.05'], display_name: 'Testhausen, Land', importance: 0.6 }];

// Zeile in FIELDS-Reihenfolge; Werte werden wie bei Overpass bei Komma/Anführungszeichen in "…" gesetzt
const q = v => /[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
function row(lat, lon, tags) { return C.FIELDS.map(f => f === 'lat' ? lat : f === 'lon' ? lon : q(tags[f] || '')).join('\t'); }
function cityRows({ transit = 0 } = {}) {
  const r = [];
  const areas = [['Nordviertel', 50.01, 10], ['Südviertel', 49.99, 10], ['Ostviertel', 50, 10.015]];
  for (const [name, lat, lon] of areas) {
    r.push(row(lat, lon, { place: 'suburb', name }));
    for (let i = 0; i < 6; i++) {
      const d = i * 0.0003;
      r.push(row(lat + d, lon, { amenity: 'restaurant', name: `${name} Essen ${i}` }));
      r.push(row(lat, lon + d, { amenity: 'bar', name: `${name} Bar ${i}` }));
      r.push(row(lat - d, lon, { leisure: 'park', name: `${name} Park ${i}` }));
      r.push(row(lat, lon - d, { tourism: 'museum', name: `${name} Museum ${i}` }));
    }
  }
  r.push(row(50.0005, 10.0005, { place: 'square', name: 'Dam', tourism: 'attraction' })); // Platz: Ort, kein Viertel
  r.push(row(50.0101, 10.0001, { amenity: 'restaurant', name: '"O Canela" Churrasqueira' }));
  r.push(row(50.0102, 10.0001, { amenity: 'bar', name: 'Bar, Café' }));
  r.push(row(50.0103, 10.0001, { place: 'locality', name: 'Flur' })); // Flur ohne Kategorie: weder Viertel noch Ort
  for (let i = 0; i < transit; i++) r.push(row(49.96 + i * 0.0012, 9.96 + i * 0.0012, { railway: 'tram_stop', name: `Halt ${i}` }));
  return '@lat\t@lon\t' + C.FIELDS.slice(2).join('\t') + '\n' + r.join('\n') + '\n';
}
// Netz: Nominatim liefert einen Treffer, Overpass die CSV oben
const live = (csv, extra) => async (u, opt, local) => {
  if (extra) { const r = await extra(u, opt, local); if (r !== undefined) return r; }
  if (u.startsWith('https://nominatim.openstreetmap.org/')) return { ok: true, status: 200, json: async () => HIT };
  if (C.OVERPASS_SERVERS.includes(u)) return { ok: true, status: 200, text: async () => csv };
};
const isOverpass = u => C.OVERPASS_SERVERS.includes(u);

test('Nominatim: App fragt über C.nominatimUrl mit 5 Treffern (für die Auswahl bei Mehrdeutigkeit)', dom, async () => {
  const w = bootApp({ fetch: live(cityRows()) });
  await search(w, CITY);
  assert.ok(w.requests.includes(C.nominatimUrl(CITY, 'de', 5)), w.requests.join('\n'));
  assert.ok(w.SMApp.data(), 'Ergebnis geladen');
});

test('Viertel live wie vorab: nur PLACE_TYPES mit Namen (C.isArea), Platz „Dam“ zählt als Sehenswürdigkeit', dom, async () => {
  const w = bootApp({ fetch: live(cityRows()) });
  await search(w, CITY);
  const { areas, pois } = w.SMApp.data();
  assert.deepEqual(Array.from(areas, a => a.name).sort(), ['Nordviertel', 'Ostviertel', 'Südviertel']);
  assert.ok(pois.some(p => p.name === 'Dam' && p.cat === 'sights'), 'Dam als Sehenswürdigkeit');
  assert.ok(!pois.some(p => p.name === 'Flur') && !areas.some(a => a.name === 'Flur'), 'Flur ohne Kategorie fällt weg');
  assert.ok(!w.document.getElementById('results').textContent.includes('Dam ·'), 'kein Viertel „Dam“');
});

test('Overpass live: C.parseOverpassCsv entfernt CSV-Anführungszeichen, auch im Tageszwischenspeicher', dom, async () => {
  const w = bootApp({ fetch: live(cityRows()) });
  await search(w, CITY);
  const names = w.SMApp.data().pois.map(p => p.name);
  assert.ok(names.includes('"O Canela" Churrasqueira'), 'innere Anführungszeichen bleiben einfach');
  assert.ok(names.includes('Bar, Café'), 'Komma-Name ohne äußere Anführungszeichen');
  assert.ok(!names.some(n => /^"[^"]*"$|""/.test(n || '')), names.filter(n => /"/.test(n || '')).join());
  const key = Object.keys(w.localStorage).find(k => k.startsWith('sm_osm4_'));
  const cached = JSON.parse(w.localStorage.getItem(key));
  assert.deepEqual(cached.fields, C.FIELDS);
  const rows = cached.text.split('\uE001').map(l => l.split('\uE000'));
  assert.ok(rows.some(r => r[C.FIELDS.indexOf('name')] === 'Bar, Café'));
  assert.ok(!cached.text.includes('\uE000\uE001') && !cached.rows, 'R7-165: Text ohne leere Spalten am Zeilenende');
});

test('Tageszwischenspeicher: Zeilen über C.rowsToTags, keine neue Overpass-Abfrage', dom, async () => {
  const w1 = bootApp({ fetch: live(cityRows()) });
  await search(w1, CITY);
  const key = Object.keys(w1.localStorage).find(k => k.startsWith('sm_osm4_'));
  const w = bootApp({ storage: { [key]: w1.localStorage.getItem(key) }, fetch: live('kaputt') });
  await search(w, CITY);
  assert.ok(!w.requests.some(isOverpass), 'kein Overpass-Aufruf');
  const { areas, pois } = w.SMApp.data();
  assert.equal(areas.length, 3);
  assert.ok(pois.some(p => p.name === 'Bar, Café'));
  assert.ok(pois.every(p => Object.values(p.tags).every(v => v !== '')), 'leere Zellen fallen weg');
});

test('Tageszwischenspeicher: Einträge im alten Format (rows) bleiben lesbar', dom, async () => {
  const w1 = bootApp({ fetch: live(cityRows()) });
  await search(w1, CITY);
  const key = Object.keys(w1.localStorage).find(k => k.startsWith('sm_osm4_'));
  const { t, n, fields, text } = JSON.parse(w1.localStorage.getItem(key));
  const rows = text.split('\uE001').map(l => l.split('\uE000'));
  const w = bootApp({ storage: { [key]: { t, n, fields, rows } }, fetch: live('kaputt') });
  await search(w, CITY);
  assert.ok(!w.requests.some(isOverpass), 'kein Overpass-Aufruf');
  assert.equal(w.SMApp.data().areas.length, 3);
});

// Vorab-Datei mit eigenem Zentrum (Feld center) bzw. ohne → Mitte der Box
function prefetchHandler(center, t = Date.now()) {
  const csv = cityRows().trim().split('\n').slice(1).map(l => l.split('\t').map(x => x.replace(/^"(.*)"$/, '$1').replace(/""/g, '"')));
  const file = { v: 1, t, city: 'Zentrumstadt', center, bbox: [49.95, 9.95, 50.05, 10.05], fields: C.FIELDS, rows: csv };
  return async u => {
    if (u === '/data/index.json') return { ok: true, status: 200, json: async () => ({ zentrumstadt: 'zentrumstadt.json' }) };
    if (u === '/data/zentrumstadt.json') return { ok: true, status: 200, json: async () => file };
  };
}
test('Stadtdatei: Feld center wird gelesen, ohne center Mitte der Box', dom, async () => {
  const w = bootApp({ fetch: prefetchHandler([50.01, 10.002]) });
  await search(w, 'Zentrumstadt');
  const g = w.SMApp.data().geo;
  assert.ok(g.lat === 50.01 && g.lon === 10.002, `${g.lat},${g.lon}`);
  assert.ok(!w.requests.some(u => u.includes('nominatim') || isOverpass(u)), 'ohne Netz');
  const nord = w.SMApp.data().areas.find(a => a.name === 'Nordviertel');
  assert.equal(nord.centerDist, Math.round(C.distM(nord, { lat: 50.01, lon: 10.002 })), 'Zentrumsabstand vom center der Datei');

  const w2 = bootApp({ fetch: prefetchHandler(null) });
  await search(w2, 'Zentrumstadt');
  const g2 = w2.SMApp.data().geo;
  assert.ok(Math.abs(g2.lat - 50) < 1e-9 && Math.abs(g2.lon - 10) < 1e-9, `${g2.lat},${g2.lon}`);
});

test('Umkreis: Auswahl der Person gilt, C.autoRadius (Stadtseiten) überstimmt sie nicht', dom, async () => {
  const w = bootApp({ fetch: live(cityRows({ transit: 70 })) });
  w.document.getElementById('radius').value = '500';
  await search(w, CITY);
  const { pois } = w.SMApp.data();
  assert.equal(C.autoRadius(pois), 800, 'autoRadius der Stadtseiten = App-Standard, nicht die Auswahl der Person');
  assert.equal(w.SMApp.view().r, 500);
});

test('R6-199: über 120 Tage alte Vorab-Daten: Hinweis mit Knopf, der live nachlädt', dom, async () => {
  const pre = prefetchHandler(null, Date.now() - 130 * 864e5);
  const w = bootApp({ fetch: live(cityRows(), pre) });
  await search(w, CITY.replace('Testhausen', 'Zentrumstadt'));
  const box = w.document.getElementById('stale');
  assert.equal(box.hidden, false);
  assert.match(box.textContent, /über 4 Monate alt/);
  box.querySelector('button').click();
  for (let i = 0; i < 100 && !box.hidden; i++) await new Promise(r => setTimeout(r, 20));
  assert.ok(w.requests.some(isOverpass), 'live geladen');
  assert.equal(box.hidden, true);
});

test('R6-199: frische Vorab-Daten ohne Hinweis', dom, async () => {
  const w = bootApp({ fetch: prefetchHandler(null) });
  await search(w, 'Zentrumstadt');
  assert.equal(w.document.getElementById('stale').hidden, true);
});

test('R6-201: Ort ohne Viertel-Knoten: Gegenden rund um bekannte Orte statt Fehler', dom, async () => {
  const csv = cityRows().split('\n').filter(l => !l.includes('\tsuburb\t')).join('\n'); // je Gegend über 10 Orte
  const w = bootApp({ fetch: live(csv) });
  await search(w, CITY);
  const { areas } = w.SMApp.data();
  assert.ok(areas.length >= 2 && areas.every(a => a.pseudo && a.name.startsWith('Rund um ')), Array.from(areas, a => a.name).join());
  assert.match(w.document.getElementById('stale').textContent, /keine Viertel/);
  const link = w.document.querySelector('#results a[href*="airbnb"]');
  assert.ok(link && !link.href.includes('Rund%20um'), 'Airbnb-Suche nur mit der Stadt');
});

test('R7-426: Vorab-Datei mit unbekannter Version → live laden, gespeicherte Favoriten bleiben, auch nach dem Neuladen', dom, async () => {
  // eins fehlt im Live-Ergebnis, zwei gleichnamige würden beim Umschreiben zu einem verschmelzen
  const favs = ['Altviertel@50.0300', 'Nordviertel@50.0100', 'Nordviertel@50.0110'];
  const fetch = live(cityRows(), async u => {
    if (u === '/data/index.json') return { ok: true, status: 200, json: async () => ({ zentrumstadt: 'zentrumstadt.json' }) };
    if (u === '/data/zentrumstadt.json') return { ok: true, status: 200, json: async () => ({ v: C.FILE_VERSION + 1, fields: C.FIELDS }) };
  });
  const stored = w => JSON.parse(w.localStorage.getItem('sm_fav'));
  const w = bootApp({ storage: { sm_fav: JSON.stringify({ zentrumstadt: favs }) }, fetch });
  await search(w, 'Zentrumstadt');
  assert.ok(w.requests.some(isOverpass), 'live geladen');
  assert.deepEqual(stored(w), { zentrumstadt: favs });

  const storage = Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)]));
  const w2 = bootApp({ storage, fetch });
  await until(() => w2.SMApp.view());
  assert.ok(!w2.requests.some(isOverpass), 'aus dem Zwischenspeicher');
  assert.equal(w2.SMApp.data().q, 'zentrumstadt');
  assert.deepEqual(stored(w2), { zentrumstadt: favs });
});

test('Ladeanzeige: empfangene Datenmenge statt geschätzter Restzeit [dc-task:0970369475]', dom, async () => {
  const bytes = Buffer.from(cityRows());
  let send, finish;
  const body = new ReadableStream({ start(c) { send = () => c.enqueue(new Uint8Array(bytes)); finish = () => c.close(); } });
  const w = bootApp({ fetch: live('', async u => isOverpass(u) ? { ok: true, status: 200, body, text: async () => '' } : undefined) });
  const $ = id => w.document.getElementById(id);
  w.TextDecoder = TextDecoder;
  const done = search(w, CITY);
  const until = async f => { for (let i = 0; i < 200 && !f(); i++) await new Promise(r => setTimeout(r, 10)); assert.ok(f(), $('ldTime').textContent + ' ' + $('ldUnit').textContent); };
  await until(() => $('ldRing').classList.contains('spin'));
  assert.equal($('ldUnit').textContent, 'vergangen', 'ohne Daten: verstrichene Zeit, keine Schätzung');
  send();
  await until(() => $('ldUnit').textContent === 'empfangen');
  assert.match($('ldTime').textContent, /^[\d.,]+ MB$/);
  finish();
  await done;
});

test('Gespeicherte Städte: eigenes Markup übersteht die Trusted-Types-Regel (sonst Fehlerhinweis bei jedem Start)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'web', 'app-more.js'), 'utf8');
  assert.doesNotMatch(src, /<[a-z][^<>`]*\sstyle=/i);
});
