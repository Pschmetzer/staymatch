// Backlog IDEEN 247–256: Rechnungen in web/reise.js und Anzeige in web/reise-ui.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../web/reise.js');
const { bootApp, search, tick, hasDom, web } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom nicht installiert (npm ci --prefix tests)' };
const boot = opt => {
  const w = bootApp(opt);
  // reise.js lädt in der Seite vor app.js; hier reicht danach, weil app.js sie erst beim Zeichnen braucht
  for (const f of ['reise.js', 'reise-ui.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8') + `\n//# sourceURL=${f}`);
  return w;
};
const choose = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('Anlass-Vorlagen: allein gibt es die Standardgruppe, sonst bleiben Namen und Anzahl', () => {
  const name = n => `Person ${n}`;
  assert.equal(T.occasionGroup('bachelor', [{ name: 'Du' }], name).people.length, 6);
  assert.deepEqual(T.occasionGroup('couple', [{ name: 'Du' }], name).people, [{ name: 'Du', type: 'romantic' }, { name: 'Person 2', type: 'romantic' }]);
  const own = T.occasionGroup('birthday', [{ name: 'Lena' }, { name: 'Tom' }, { name: 'Mia' }], name);
  assert.deepEqual(own.people.map(p => p.name), ['Lena', 'Tom', 'Mia']);
  assert.equal(T.occasionGroup('family', [{ name: 'Du' }], name).kids, 2);
  assert.equal(T.occasionGroup('', [], name), null);
  assert.equal(T.occasionGroup('__proto__', [], name), null);
});

test('Anlass wählen setzt Gruppe, Wünsche und Kinder; Rückgängig stellt alles wieder her', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  choose(w, 'occasion', 'family');
  await tick(5);
  assert.equal($('people').querySelectorAll('.person').length, 2);
  assert.equal($('kids').value, '2');
  assert.ok(w.document.querySelector('#wishes input[value="quiet"]').checked);
  $('undoBtn').click();
  assert.equal($('people').querySelectorAll('.person').length, 1);
  assert.equal($('kids').value, '0');
  assert.ok(!w.document.querySelector('#wishes input[value="quiet"]').checked);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_occasion')), 'family');
});

test('Altersgerecht: Kennzahlen nur mit Kindern oder Großeltern; ruhiges Viertel mit Apotheke schneidet besser ab', () => {
  const at = { lat: 48.2, lon: 16.37 };
  const places = [{ lat: 48.2, lon: 16.371, tags: { amenity: 'pharmacy' } }, { lat: 48.201, lon: 16.37, tags: { leisure: 'playground' } }];
  const calm = { ...at, counts: { party: 2, clubs: 0 }, nearest: { transit: 150 } };
  const loud = { ...at, counts: { party: 40, clubs: 5 }, nearest: { transit: 900 } };
  assert.equal(T.ageFacts(calm, places, 800, {}), null);
  const a = T.ageFacts(calm, places, 800, { kids: 1, seniors: 2 }), b = T.ageFacts(loud, places, 800, { kids: 1, seniors: 2 });
  assert.equal(a.playgrounds, 1);
  assert.ok(a.pharmacy > 50 && a.pharmacy < 100);
  assert.ok(b.loud && !a.loud);
  assert.ok(a.score > b.score);
});

test('Großeltern: Hinweis auf jeder Karte, Feld wird gemerkt und geteilt', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await search(w, 'Wien');
  $('seniors').value = '2'; $('seniors').dispatchEvent(new w.Event('input', { bubbles: true }));
  await tick(400);
  const hints = w.document.querySelectorAll('#results .agehint');
  assert.equal(hints.length, w.document.querySelectorAll('#results article').length);
  assert.match(hints[0].textContent, /Mit Großeltern: .*Bahn/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_form')).se, 2);
  const link = w.StayMatch.shareEncode({ c: 'Wien', se: 2, fairness: 0.6, people: [{ name: 'A', type: 'chill' }], wishes: [] });
  assert.equal(w.StayMatch.shareDecode(link).form.se, 2);
});

test('Offsite-Rollen: eigene Gewichte, erkennbar, überstehen den Teilen-Link', () => {
  const SM = require('../web/core.js') && (require('../web/scoring.js'), globalThis.StayMatch);
  for (const k of Object.keys(T.ROLES)) {
    assert.deepEqual(Object.keys(T.ROLES[k]).sort(), Object.keys(SM.CATEGORIES).sort(), k);
    const p = SM.cleanPerson({ name: 'A', ...T.rolePerson('role:' + k) });
    assert.equal(T.roleOf(p), k);
    const link = SM.shareEncode({ c: 'Wien', fairness: 0.6, people: [p], wishes: [] });
    assert.equal(T.roleOf(SM.shareDecode(link).people[0]), k);
  }
  assert.equal(T.rolePerson('role:__proto__'), null);
  assert.equal(T.roleOf({ type: 'chill' }), null);
});

test('Firmen-Offsite: Personen bekommen Rollen, die Auswahl zeigt sie', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  choose(w, 'occasion', 'offsite');
  await tick(5);
  const sels = [...$('people').querySelectorAll('.person select')];
  assert.equal(sels.length, 6);
  assert.deepEqual(sels.slice(0, 3).map(s => s.value), ['role:work', 'role:meeting', 'role:wifi']);
  assert.match($('people').textContent, /Ruhige Cafés, Bahn/);
  sels[0].value = 'party'; sels[0].dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(JSON.parse(w.localStorage.getItem('sm_people'))[0].type, 'party');
  assert.ok(!JSON.parse(w.localStorage.getItem('sm_people'))[0].custom);
});

test('Bewertungen: fällig erst nach der Abreise; gute und schlechte verschieben die Gewichte begrenzt', () => {
  const area = { name: 'Gràcia', norm: { party: 1, chill: 0.9, food: 0.5 } };
  let list = T.addVisit([], 'Barcelona', area, '2026-06-10');
  assert.equal(T.dueVisit(list, '2026-06-10'), null);
  assert.equal(T.dueVisit(list, '2026-06-11').name, 'Gràcia');
  assert.equal(T.taste(list).n, 0);
  list = [{ ...list[0], stars: 1 }];
  const bad = T.taste(list);
  assert.ok(bad.w.party < 0 && bad.w.party >= -0.3);
  assert.ok(T.withTaste({ party: 1 }, bad).party < 1);
  assert.ok(T.taste([{ ...list[0], stars: 5 }]).w.party > 0);
  assert.equal(T.addVisit(list, 'Barcelona', area, '2027-01-01')[0].stars, 1);
  assert.deepEqual(T.cleanVisits([null, { name: 1 }, 'x']), []);
});

test('Bewertung: nach der Reise wird gefragt, die Sterne werden gespeichert', dom, async () => {
  const w = boot({ storage: { sm_visits: [{ city: 'Wien', name: 'Neubau', checkout: '2020-01-01', norm: { party: 1 } }] } }), $ = id => w.document.getElementById(id);
  assert.match($('rateBox').textContent, /Wie zufrieden warst du mit Neubau \(Wien\)\?/);
  [...$('rateBox').querySelectorAll('button')].find(b => /^5/.test(b.textContent)).click();
  assert.equal(JSON.parse(w.localStorage.getItem('sm_visits'))[0].stars, 5);
  assert.match($('rateBox').textContent, /fließt leicht in die Wertung ein/);
  await search(w, 'Wien');
  // ein anderes Viertel als das schon bewertete: dasselbe würde nur erneuert, nicht ergänzt
  const link = [...w.document.querySelectorAll('#results article')].find(a => !/Neubau/.test(a.querySelector('h3').textContent)).querySelector('a.btn');
  link.addEventListener('click', e => e.preventDefault());
  link.click();
  assert.equal(JSON.parse(w.localStorage.getItem('sm_visits')).length, 2);
});

const place = (name, dy, tags) => ({ name, lat: 41.4 + dy, lon: 2.16, tags });
const BCN = [place('Museu', 0.001, { tourism: 'museum', wikidata: 1 }), place('Plaça', 0.002, { historic: 'monument' }), place('Platja', 0.01, { natural: 'beach' }),
  place('Parc', 0.003, { leisure: 'park' }), place('Can Pep', 0.001, { amenity: 'restaurant' }), place('Bar Sol', 0.001, { amenity: 'bar' }), place('Sala', 0.002, { amenity: 'nightclub' }),
  place('Zoo', 0.004, { tourism: 'zoo' }), place('Weit weg', 0.1, { tourism: 'museum' })];
const AT = { name: 'Gràcia', lat: 41.4, lon: 2.16 };

test('Tagesplan: Vormittag Sehenswertes, Nachmittag Strand, abends Bar; mit Kindern Zoo statt Bar', () => {
  const party = [{ w: { party: 1, clubs: 0.2 } }];
  const [d1, d2] = T.dayPlan({ area: AT, places: BCN, r: 800, ppl: party, nights: 2 });
  assert.deepEqual(d1.slots.map(s => [s.slot, s.place.name]), [['morning', 'Museu'], ['noon', 'Platja'], ['evening', 'Can Pep'], ['late', 'Bar Sol']]);
  assert.equal(d2.slots.find(s => s.slot === 'late').place.name, 'Sala');
  const names = T.dayPlan({ area: AT, places: BCN, r: 800, ppl: party, nights: 9, ages: { kids: 1 } }).flatMap(d => d.slots.map(s => s.place.name));
  assert.ok(names.includes('Zoo') && !names.includes('Bar Sol') && !names.includes('Sala') && !names.includes('Weit weg'));
  assert.equal(new Set(names).size, names.length);
});

test('Vor Ort: Plan öffnet sich aus der Karte und zeigt Tage', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await search(w, 'Barcelona');
  await tick(10);
  w.document.querySelector('#results button[data-plan]').click();
  assert.equal($('planBox').hidden, false);
  assert.match($('planH').textContent, /^Vor Ort: /);
  assert.match($('planBox').textContent, /Tag 1.*Vormittag · /);
  [...$('planBox').querySelectorAll('button')].find(b => b.textContent === 'Plan schließen').click();
  assert.equal($('planBox').hidden, true);
});

test('Tagesroute: kurze Reihenfolge ab der Unterkunft, mit Großeltern weniger Stopps', () => {
  const places = [0.006, 0.002, 0.008, 0.004, 0.001, 0.005, 0.003, 0.007].map((dy, i) => place('S' + i, dy, { tourism: 'attraction' }));
  const route = T.walkRoute({ start: AT, places });
  const order = route.stops.map(s => s.place.lat);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(route.stops.length, 7);
  assert.equal(route.m, route.stops.reduce((x, s) => x + s.m, 0));
  assert.equal(T.walkRoute({ start: AT, places, ages: { seniors: 1 } }).stops.length, 4);
  assert.equal(T.walkRoute({ start: AT, places: places.slice(0, 1) }), null);
});

test('Vor Ort: Tagesroute steht im Plan, Fußwege verlinken auf OpenStreetMap', dom, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await search(w, 'Barcelona');
  await tick(10);
  w.document.querySelector('#results button[data-plan]').click();
  assert.match($('planBox').textContent, /Tagesroute zu Fuß.*Stopps/);
  assert.match($('planBox').querySelector('a[href*="directions"]').href, /^https:\/\/www\.openstreetmap\.org\/directions\?engine=fossgis_osrm_foot/);
});

test('Öffnungszeiten: Tage, über Mitternacht, Ausnahmen; Unlesbares bleibt unbekannt', () => {
  const fr = 4, mo = 0;
  assert.deepEqual(T.openAt('Mo-Th 18:00-02:00; Fr,Sa 18:00-03:00; Su off', fr, 1500), { open: true, until: '03:00' });
  assert.deepEqual(T.openAt('Mo-Th 18:00-02:00; Fr,Sa 18:00-03:00; Su off', 6, 1260), { open: false });
  assert.deepEqual(T.openAt('24/7', mo, 1500), { open: true, until: '' });
  assert.deepEqual(T.openAt('12:00-15:00,19:00-23:00', mo, 1260), { open: true, until: '23:00' });
  assert.deepEqual(T.openAt('Mo-Su,PH 18:00+', mo, 1380), { open: true, until: '' });
  assert.deepEqual(T.openAt('Mo-Th 10:00-20:00, Fr 10:00-22:00', fr, 1260), { open: true, until: '22:00' });
  assert.deepEqual(T.openAt('Sa-Mo 20:00-24:00', mo, 1260), { open: true, until: '00:00' });
  for (const odd of ['', 'sunset-02:00', 'Apr-Oct 10:00-20:00', '"auf Anfrage"']) assert.equal(T.openAt(odd, mo, 1260), null, odd);
});

const el = (name, dy, tags) => ({ type: 'node', lat: 41.4 + dy, lon: 2.16, tags: { name, ...tags } });
const DETAILS = { elements: [el('Offen', 0.001, { amenity: 'bar', opening_hours: '24/7', website: 'https://example.org/', phone: '+34 123 456 789' }),
  el('Zu', 0.002, { amenity: 'bar', opening_hours: 'off' }), el('Ohne', 0.003, { amenity: 'pub', website: 'javascript:alert(1)' }),
  el('Fern', 0.05, { amenity: 'bar', opening_hours: '24/7' }), { type: 'way', center: { lat: 41.4, lon: 2.161 }, tags: { amenity: 'restaurant' } }] };

test('Heute Abend: nur offene Bars in Laufweite, unbekannte getrennt; nur sichere Links', () => {
  const list = T.parseDetails(DETAILS, AT), r = T.tonight(list, 0, 1260);
  assert.deepEqual(r.open.map(p => p.name), ['Offen']);
  assert.deepEqual(r.unknown.map(p => p.name), ['Ohne']);
  assert.equal(T.webLink(r.unknown[0].tags), '');
  assert.equal(T.phoneLink(r.open[0].tags), '+34 123 456 789');
  assert.match(T.detailsQuery(AT), /around:800,41\.4000,2\.1600/);
});

test('Vor Ort: Details kommen erst auf Knopfdruck; bei Fehler Hinweis und neuer Versuch', dom, async () => {
  let asked = 0, fail = true;
  const w = boot({ fetch: async (u) => {
    if (!/interpreter/.test(u)) return;
    asked++;
    return fail ? { ok: false, status: 504 } : { ok: true, status: 200, json: async () => DETAILS };
  } }), $ = id => w.document.getElementById(id);
  await search(w, 'Barcelona');
  await tick(10);
  w.document.querySelector('#results button[data-plan]').click();
  assert.equal(asked, 0);
  $('loadDetails').click();
  await tick(20);
  assert.match($('planBox').textContent, /konnten nicht geladen werden/);
  fail = false; $('loadDetails').click();
  await tick(20);
  assert.match($('planBox').textContent, /Heute Abend/);
});

test('Restaurants für Gruppen: zu kleine fallen weg, reservierbare mit Kontakt zuerst', () => {
  const r = (name, m, tags) => ({ name, m, tags: { amenity: 'restaurant', ...tags } });
  const list = [r('Nah', 50, {}), r('Klein', 60, { capacity: '4' }), r('Nein', 70, { reservation: 'no', phone: '+34 111 222 333' }),
    r('Gut', 400, { reservation: 'yes', capacity: '60', phone: '+34 111 222 333' }), r('Weit', 2000, { reservation: 'yes' })];
  assert.deepEqual(T.groupRestaurants(list, 6).map(p => p.name), ['Gut', 'Nah', 'Nein']);
});

test('Clubs: Eintritt, Dresscode und Alter nur, wenn eingetragen', () => {
  const c = (name, m, tags) => ({ name, m, tags: { amenity: 'nightclub', ...tags } });
  const [a, b, ...rest] = T.clubs([c('A', 100, { charge: '15 EUR', dress_code: 'smart', min_age: '18' }), c('B', 200, {}), c('Weit', 3000, {})]);
  assert.deepEqual([a.fee.amount, a.dress, a.age], ['15 EUR', 'smart', 18]);
  assert.deepEqual([b.fee, b.dress, b.age], [{ amount: '', free: false, paid: false }, '', null]);
  assert.equal(rest.length, 0);
});

test('Kostenlos: immer frei, zeitweise frei und zum Nachsehen getrennt', () => {
  const m = (name, tags) => ({ name, m: 100, tags: { tourism: 'museum', ...tags } });
  const r = T.freeCulture([m('Frei', { fee: 'no' }), m('Sonntag', { fee: 'yes', 'fee:conditional': 'no @ (Su[1] 10:00-14:00)' }),
    m('Fragen', { website: 'https://example.org/' }), m('Teuer', { fee: 'yes' })]);
  assert.deepEqual([r.always.map(p => p.name), r.times.map(p => [p.name, p.when]), r.ask.map(p => p.name)], [['Frei'], [['Sonntag', 'Su[1] 10:00-14:00']], ['Fragen']]);
  assert.equal(T.tourSearch('São Paulo'), 'https://duckduckgo.com/?q=free%20walking%20tour%20S%C3%A3o%20Paulo');
});
