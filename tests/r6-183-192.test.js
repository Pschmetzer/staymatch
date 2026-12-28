// Backlog R6-183 bis R6-192: Luxus-Wunsch im Viertel-Finder und Datenprüfungen. Läuft mit: node --test tests/r6-183-192.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, tick, search, hasDom, web } = require('./helpers/app-dom.js');
const skip = hasDom ? false : 'jsdom fehlt (npm ci --prefix tests)';

const $ = (w, id) => w.document.getElementById(id);
const wish = async (w, value, on = true) => {
  const cb = w.document.querySelector(`#wishes input[value="${value}"]`);
  cb.checked = on; cb.dispatchEvent(new w.Event('change', { bubbles: true }));
  await tick(5);
};
const budget = async (w, v) => { $(w, 'budgetMode').value = 'night'; $(w, 'budget').value = String(v); $(w, 'budget').dispatchEvent(new w.Event('input', { bubbles: true })); await tick(5); };

test('R6-183: mit Luxus-Wunsch warnt ein knappes Budget pro Nacht und Zimmer', { skip }, async () => {
  const w = bootApp({ storage: { sm_wishes: [] } });
  await budget(w, 120);
  assert.doesNotMatch($(w, 'budgetInfo').textContent, /Hotel-Stil/);
  await wish(w, 'luxury');
  assert.match($(w, 'budgetInfo').textContent, /Für Hotel-Stil knapp: unter 150 € pro Nacht und Zimmer/);
  await budget(w, 150);
  assert.doesNotMatch($(w, 'budgetInfo').textContent, /Hotel-Stil/);
  await wish(w, 'luxury', false);
  await budget(w, 120);
  assert.doesNotMatch($(w, 'budgetInfo').textContent, /Hotel-Stil/);
});

// Ergebnisse für eine vorab geladene Stadt (Daten aus web/data, ohne Netz)
async function booted(storage) {
  const w = bootApp({ storage: { sm_wishes: [], ...storage } });
  await search(w, 'Salzburg');
  return w;
}
const link = w => new URL(w.document.querySelector('#results a.btn').href);

test('R6-184: bei Luxus-Wunsch setzt der Airbnb-Link einen Mindestpreis', { skip }, async () => {
  const w = await booted();
  await budget(w, 300);
  await tick(350); // Links werden verzögert erneuert
  assert.equal(link(w).searchParams.get('price_min'), null);
  await wish(w, 'luxury');
  assert.equal(link(w).searchParams.get('price_min'), '150');
  assert.equal(link(w).searchParams.get('price_max'), '300');
  assert.match($(w, 'budgetInfo').textContent, /Mit Luxus sucht Airbnb erst ab 150 € pro Nacht/);
  await wish(w, 'luxury', false);
  assert.equal(link(w).searchParams.get('price_min'), null);
  assert.doesNotMatch($(w, 'budgetInfo').textContent, /Mit Luxus/);
});

test('R6-184: airbnbUrl ohne Budget oder mit unsinnigem Mindestpreis lässt price_min weg', { skip }, () => {
  const w = bootApp();
  const q = o => new URL(w.StayMatch.airbnbUrl({ lat: 47.8, lon: 13.04, name: 'A', city: 'B', ...o })).searchParams;
  assert.equal(q({ priceMinNight: 100 }).get('price_min'), null);
  assert.equal(q({ priceMaxNight: 100, priceMinNight: 100 }).get('price_min'), null);
  assert.equal(q({ priceMaxNight: 101, priceMinNight: 50.4 }).get('price_min'), '50');
});

test('R6-185: „Ganze Unterkunft“ setzt room_types[] im Airbnb-Link, das Plugin liest ihn wieder', { skip }, async () => {
  const w = await booted();
  assert.deepEqual(link(w).searchParams.getAll('room_types[]'), []);
  await wish(w, 'whole');
  assert.deepEqual(link(w).searchParams.getAll('room_types[]'), ['Entire home/apt']);
  require('../extension/parse.js');
  assert.equal(globalThis.StayMatchParse.searchFilters(link(w).href).wholeOnly, true);
  await wish(w, 'whole', false);
  assert.deepEqual(link(w).searchParams.getAll('room_types[]'), []);
});

test('R6-186: der Ergebnis-Kopf nennt die gewählten Wünsche', { skip }, async () => {
  const w = await booted();
  assert.doesNotMatch($(w, 'resSummary').textContent, /Wünsche/);
  await wish(w, 'luxury'); await wish(w, 'whole'); await wish(w, 'quiet');
  assert.match($(w, 'resSummary').textContent, /Wünsche: Ganze Unterkunft, kein Zimmer · Luxus · Ruhig\./);
  await wish(w, 'luxury', false); await wish(w, 'whole', false); await wish(w, 'quiet', false);
  assert.doesNotMatch($(w, 'resSummary').textContent, /Wünsche/);
});

test('R6-187: es steht da, welche Wünsche nur das Plugin prüft (deutsch und englisch)', () => {
  const read = f => fs.readFileSync(path.join(web, f), 'utf8');
  assert.match(read('app.html'), /Ohne Plugin wirken „Ganze Unterkunft“, „Luxus“, „Superhost“/);
  assert.match(read('en/app.html'), /Without the plugin, “Entire place”, “Luxury”, “Superhost”/);
});

test('R6-188: bei Luxus-Wunsch bekommt das beste €€€-Viertel „Gehobene Lage“', { skip }, () => {
  const w = bootApp();
  const area = (name, total, tier) => ({ name, tier, group: { total, scores: [total] }, nearest: {}, centerDist: 100 });
  const ranked = [area('A', 90, 2), area('B', 70, 3), area('C', 80, 3)];
  const marked = opts => w.StayMatch.awards(ranked, [{ type: 'chill' }], opts).map(x => x.includes('✨ Gehobene Lage'));
  assert.deepEqual([...marked({ luxury: true })], [false, false, true]);
  assert.deepEqual([...marked()], [false, false, false]);
  assert.ok([...w.StayMatch.awards([area('A', 90, 1)], [{ type: 'chill' }], { luxury: true })[0]].every(x => !x.includes('Gehobene')));
});

test('R6-188: das Abzeichen erscheint und verschwindet mit dem Haken', { skip }, async () => {
  const w = await booted();
  const badges = () => [...w.document.querySelectorAll('#results .badge')].filter(b => b.textContent === '✨ Gehobene Lage').length;
  assert.equal(badges(), 0);
  await wish(w, 'luxury');
  assert.equal(badges(), 1);
  await wish(w, 'luxury', false);
  assert.equal(badges(), 0);
});

test('R6-189: Wunsch-Schlüssel in app.html, app.js und extension/rank.js sind gleich', () => {
  require('../extension/rank.js');
  const R = globalThis.StayMatchRank;
  const html = f => [...fs.readFileSync(path.join(web, f), 'utf8').match(/<fieldset id="wishes"[\s\S]*?<\/fieldset>/)[0].matchAll(/value="([^"]+)"/g)].map(m => m[1]).sort();
  const app = [...fs.readFileSync(path.join(web, 'app.js'), 'utf8').match(/const WISH_KEYS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).sort();
  const plugin = [...Object.keys(R.WISHES), ...Object.keys(R.REVIEW_WISHES)].sort();
  require('../extension/extras.js');
  // IDEEN 410: „Küche“ prüft das Plugin als Zusatzwunsch gegen die Ausstattung, nicht in rank.js
  assert.ok(globalThis.StayMatchExtras.EXTRA_WISHES.kitchen);
  assert.deepEqual(app, [...plugin, 'kitchen'].sort(), 'WISH_KEYS ↔ rank.js (WISHES + REVIEW_WISHES) + Küche');
  assert.deepEqual(html('app.html'), app, 'app.html ↔ WISH_KEYS');
  assert.deepEqual(html('en/app.html'), app, 'en/app.html ↔ WISH_KEYS');
});

test('R6-192: jede vorab geladene Datei hat alle Spalten aus C.FIELDS', () => {
  const C = require('../shared/core.js');
  const dir = path.join(web, 'data');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'index.json')) {
    const { fields } = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.deepEqual(C.FIELDS.filter(x => !C.OPTIONAL_FIELDS.includes(x) && !fields.includes(x)), [], f); // name:de/en: erst nach dem nächsten Abruf
  }
});

test('R6-192: fehlt eine Spalte, lädt die App live statt die Kategorie still auf null zu zählen', { skip }, async () => {
  const stale = { city: 'Salzburg', t: Date.now(), bbox: [47.7, 13, 47.9, 13.1], center: [47.8, 13.04], fields: ['lat', 'lon', 'place', 'name'], rows: [] };
  const w = bootApp({ fetch: async u => u.endsWith('/data/salzburg.json') ? { ok: true, status: 200, json: async () => stale } : undefined });
  await search(w, 'Salzburg');
  assert.ok(w.requests.some(u => u.includes('nominatim')), 'Ortssuche für die Live-Abfrage');
  const ok = bootApp();
  await search(ok, 'Salzburg');
  assert.ok(!ok.requests.some(u => u.includes('nominatim')), 'vollständige Datei: keine Live-Abfrage');
});

test('Gebühren-Schalter: der Preisfilter im Airbnb-Link sinkt um 15 %, das Budget bleibt', { skip }, async () => {
  const w = await booted();
  await budget(w, 300);
  await tick(350);
  assert.equal(link(w).searchParams.get('price_max'), '300');
  $(w, 'fees').checked = true; $(w, 'fees').dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(link(w).searchParams.get('price_max'), '255');
  assert.equal($(w, 'budget').value, '300');
  assert.match($(w, 'budgetInfo').textContent, /bis 255 € pro Nacht/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_form')).fee, true);
});

test('Währung: Anzeige, Schwelle, Airbnb-Link und Übergabe ans Plugin folgen der Wahl', { skip }, async () => {
  const w = await booted();
  w.document.documentElement.dataset.staymatchExtension = '0.5.0'; // nur dann liegt die Reise fürs Plugin bereit
  await budget(w, 300);
  $(w, 'currency').value = 'CHF'; $(w, 'currency').dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(link(w).searchParams.get('currency'), 'CHF');
  assert.equal(link(w).searchParams.get('price_max'), '300');
  assert.match($(w, 'budgetInfo').textContent, /300 CHF pro Nacht/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_form')).cur, 'CHF');
  assert.equal(JSON.parse(w.localStorage.getItem('sm_trip')).currency, 'CHF');
});

test('Währung: Zeichen und Kurse wie im Plugin, unbekannte Angaben fallen auf Euro', { skip }, () => {
  const S = bootApp().StayMatch;
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'extension', 'rank.js'), 'utf8');
  const rank = Function(`return (${/const PER_EUR = (\{[^}]*\})/.exec(src)[1]})`)();
  for (const [code, [sym, rate]] of Object.entries(S.CURRENCIES)) assert.equal(rank[sym], rate, code);
  assert.equal(S.curCode('__proto__'), 'EUR');
  assert.equal(S.shareDecode(S.shareEncode({ c: 'x', fairness: 0.6, people: [{ name: 'A', type: 'party' }], wishes: [], cur: 'GBP' })).form.cur, 'GBP');
});

test('Währung: der Budget-Schieberegler nennt das Zeichen und reicht bei Kronen weiter', { skip }, async () => {
  const w = await booted();
  await budget(w, 300);
  $(w, 'currency').value = 'CZK'; $(w, 'currency').dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.match($(w, 'budgetRange').getAttribute('aria-valuetext'), /^300 Kč /);
  assert.equal($(w, 'budgetRange').max, '25000'); // pro Nacht: 1000 € × 25
});
