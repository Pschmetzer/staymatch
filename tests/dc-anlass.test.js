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
