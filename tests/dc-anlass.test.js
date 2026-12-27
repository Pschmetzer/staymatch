// Besondere Gruppenreisen (IDEEN 809–813): web/app-anlass.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const H = require('./helpers/app-dom.js');
const skip = !H.hasDom && 'jsdom nicht installiert (npm ci --prefix tests)';

const boot = opt => {
  const w = H.bootApp(opt);
  for (const f of ['app-runde.js', 'app-anlass.js']) w.eval(fs.readFileSync(path.join(H.web, f), 'utf8') + `\n//# sourceURL=${f}`);
  return w;
};
const pick = (w, id) => { const s = w.document.getElementById('trKind'); s.value = id; s.onchange(); };

test('Erasmus: Gewichte für alle, Aufteilung auf Unterkünfte mit Airbnb-Links', { skip }, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await H.search(w, 'Barcelona');
  pick(w, 'erasmus');
  assert.deepEqual({ ...w.SMRunde.trip.api.split(30, 6) }, { n: 30, units: 5, adults: 6 });
  assert.deepEqual({ ...w.SMRunde.trip.api.split(33, 40) }, { n: 33, units: 3, adults: 11 });
  assert.match($('trSplit').textContent, /30 Personen: 5 Unterkünfte/);
  assert.equal($('trLinks').querySelectorAll('a').length, 3);
  assert.match($('trLinks').querySelector('a').href, /airbnb\..*adults=6/);
  $('trBody').querySelector('[data-weights]').click();
  assert.equal(w.SMApp.people()[0].custom.transit, 1);
  assert.equal(w.localStorage.getItem('sm_reiseart'), '"erasmus"');
  assert.deepEqual(w.errors, []);
  w.close();
});

// Nachgestellte Ortssuche und Overpass (kein Netz)
const net = (venue, overpass) => async u => {
  if (u.startsWith('https://nominatim.') && /Arena|Schloss/.test(decodeURIComponent(u))) return { ok: true, status: 200, json: async () => [venue] };
  if (overpass && u.includes('/api/interpreter')) return { ok: true, status: 200, json: async () => overpass() };
  return undefined;
};

test('Hochzeit: Airbnb-Suche rund um die Location, ohne vorherige Viertelsuche', { skip }, async () => {
  const w = boot({ fetch: net({ lat: '41.40', lon: '2.15', display_name: 'Schloss Beispiel, Carrer X, Barcelona, Spanien' }) }), $ = id => w.document.getElementById(id);
  pick(w, 'wedding');
  $('trPlace').value = 'Schloss Beispiel';
  $('trFind').click();
  await H.until(() => $('trStay'));
  const url = new URL($('trStay').href);
  assert.match(url.hostname, /airbnb/);
  assert.equal(url.searchParams.get('adults'), '2');
  assert.ok(Math.abs(+url.searchParams.get('ne_lat') - 41.40 - 3000 / 111320) < 1e-4);
  $('trRadius').value = '8000';
  $('trRadius').onchange();
  assert.ok(Math.abs(+new URL($('trStay').href).searchParams.get('ne_lat') - 41.40 - 8000 / 111320) < 1e-4);
  assert.deepEqual(w.errors, []);
  w.close();
});

// Eine Linie „U9“, die beim Gelände und in einem weiter entfernten Viertel hält
const overpassFor = stop => () => ({ elements: [
  { type: 'relation', id: 1, tags: { route: 'subway', ref: 'U9' }, members: [{ type: 'node', ref: 11 }, { type: 'way', ref: 5 }, { type: 'node', ref: 12 }] },
  { type: 'relation', id: 2, tags: { route: 'subway', ref: 'U9' }, members: [{ type: 'node', ref: 12 }] },
  { type: 'node', id: 11, lat: 41.38, lon: 2.12 },
  { type: 'node', id: 12, lat: stop.lat, lon: stop.lon },
] });
const ARENA = { lat: '41.38', lon: '2.12', display_name: 'Arena, Barcelona, Spanien' };

async function venueSearch(w, id, name = 'Arena') {
  const $ = i => w.document.getElementById(i);
  pick(w, id);
  $('trPlace').value = name;
  $('trFind').click();
  await H.until(() => $('trRank'));
  return [...$('trRank').children].map(li => li.textContent);
}

test('Festival: Viertel mit direkter Linie zum Gelände stehen vorn', { skip }, async () => {
  const stop = {};
  const w = boot({ fetch: net(ARENA, () => overpassFor(stop)()) });
  await H.search(w, 'Barcelona');
  const far = [...w.SMApp.view().okAreas].sort((a, b) => w.StayMatch.distM(b, { lat: 41.38, lon: 2.12 }) - w.StayMatch.distM(a, { lat: 41.38, lon: 2.12 }))[0];
  Object.assign(stop, { lat: far.lat, lon: far.lon });
  const rows = await venueSearch(w, 'festival');
  assert.match(rows[0], /direkt mit U9/);
  assert.ok(rows.some(r => /keine direkte Linie/.test(r)), 'andere Viertel ohne Linie folgen');
  assert.equal(rows.length, 5);
  const q = w.SMRunde.trip.api.linesQuery({ lat: 41.38, lon: 2.12 }, [41, 2, 42, 3]);
  assert.match(q, /around:800,41\.38000,2\.12000.*rel\(bn\).*node\(r\)\(41\.0000,2\.0000,42\.0000,3\.0000\)/);
  assert.equal(w.SMRunde.trip.api.parseLines(overpassFor({ lat: 1, lon: 1 })()).length, 1);
  assert.deepEqual(w.errors, []);
  w.close();
});

test('Festival: ohne Linien-Antwort wird nach Entfernung sortiert und das gesagt', { skip }, async () => {
  const w = boot({ fetch: net(ARENA) });
  await H.search(w, 'Barcelona');
  await venueSearch(w, 'festival');
  assert.match(w.document.getElementById('trVenue').textContent, /nur nach Entfernung/);
  w.close();
});

test('Auswärtsfahrt: Kneipen zählen mit und werden genannt', { skip }, async () => {
  const w = boot({ fetch: net(ARENA) });
  await H.search(w, 'Barcelona');
  const rows = await venueSearch(w, 'away');
  assert.ok(rows.every(r => /\d+ Kneipen und Bars/.test(r)));
  const at = { lat: 0, lon: 0 }, area = (name, lat, party) => ({ name, lat, lon: 0, counts: { party } });
  const list = [area('nah ohne Kneipen', 0.001, 0), area('etwas weiter mit Kneipen', 0.01, 30)];
  assert.equal(w.SMRunde.trip.api.rankByVenue(list, at, [], true)[0].area.name, 'etwas weiter mit Kneipen');
  assert.equal(w.SMRunde.trip.api.rankByVenue(list, at, [], false)[0].area.name, 'nah ohne Kneipen');
  w.close();
});

test('Abschlussfahrt: Gruppe auf Unterkünfte verteilt, Hinweise zur Buchung', { skip }, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await H.search(w, 'Barcelona');
  pick(w, 'club');
  $('trTotal').value = '42';
  $('trTotal').oninput();
  assert.match($('trSplit').textContent, /42 Personen: 6 Unterkünfte mit je bis zu 7 Personen/);
  assert.match($('trTips').textContent, /volljährig/);
  $('trBody').querySelector('[data-weights]').click();
  assert.equal(w.SMApp.people()[0].custom.party, -0.6);
  pick(w, '');
  assert.equal($('trBody').textContent, '');
  w.close();
});

test('Reiseart bleibt nach dem Neuladen gewählt', { skip }, () => {
  for (const [id, part] of [['erasmus', '#trSplit'], ['wedding', '#trRadius'], ['festival', '#trPlace'], ['away', '#trPlace'], ['club', '#trTips']]) {
    const w = boot({ storage: { sm_reiseart: JSON.stringify(id) } });
    assert.equal(w.document.getElementById('trKind').value, id);
    assert.ok(w.document.querySelector(part), id);
    assert.deepEqual(w.errors, []);
    w.close();
  }
});
