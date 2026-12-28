// Reisezeit prüfen (web/app-trip.js): Wetter. Ohne Netz, fetch ist nachgestellt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, tick, hasDom, web } = require('./helpers/app-dom.js');

const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const wins = [];
test.after(() => wins.forEach(w => w.close()));
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
// net(url) liefert eine Antwort für fremde Hosts oder undefined
async function boot(net = () => undefined) {
  const w = bootApp({ fetch: async u => net(u) });
  wins.push(w);
  for (const f of ['app-extra.js', 'gruppe.js', 'insights.js', 'app-more.js', 'app-trip.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8') + `\n//# sourceURL=${f}`);
  await search(w, 'Barcelona');
  return w;
}
const rainy = json({ daily: { time: ['a', 'b'], precipitation_sum: [8, 5], temperature_2m_max: [14, 16] } });

test('Wetter: nahe Reise nimmt die Vorhersage, ferne dieselben Tage eines vergangenen Jahres', dom, async () => {
  const w = await boot(), T = w.StayMatchTrip, geo = { lat: 41.4, lon: 2.17 };
  const near = T.weatherRequest(geo, '2027-03-05', '2027-03-08', '2027-03-01');
  assert.equal(near.past, false);
  assert.match(near.url, /^https:\/\/api\.open-meteo\.com\/.*start_date=2027-03-05&end_date=2027-03-08$/);
  const far = T.weatherRequest(geo, '2027-06-01', '2027-06-05', '2027-03-01');
  assert.equal(far.year, 2026);
  assert.match(far.url, /^https:\/\/archive-api\.open-meteo\.com\/.*start_date=2026-06-01&end_date=2026-06-05$/);
  assert.equal(T.weatherSummary({ daily: { precipitation_sum: [null], temperature_2m_max: [null] } }), null);
  assert.equal(T.weatherSummary({ error: true }), null);
});

test('Wetter: erst nach Klick eine Anfrage; bei Regen wird ein Viertel für drinnen genannt', dom, async () => {
  const w = await boot(u => /open-meteo/.test(u) ? rainy : undefined), $ = id => w.document.getElementById(id);
  assert.equal($('tripBox').hidden, false);
  assert.ok(!w.requests.some(u => /open-meteo/.test(u)), 'ohne Klick keine Anfrage');
  $('tripGo').click();
  await until(() => /°C/.test($('tripOut').textContent));
  assert.match($('tripOut').textContent, /an 2 von 2 Tagen Regen.*15 °C/);
  assert.match($('tripOut').textContent, /die meisten Orte drinnen/);
  $('checkin').value = day(40); $('checkout').value = day(43);
  $('checkin').dispatchEvent(new w.Event('change'));
  assert.equal($('tripOut').textContent, '', 'neue Daten: alte Auskunft weg');
});

test('Regenplan: klappt bei nassem Wetter von selbst auf, neue Daten nehmen den Hinweis zurück', dom, async () => {
  const w = await boot(u => /open-meteo/.test(u) ? rainy : undefined), $ = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(web, 'app-reise.js'), 'utf8') + '\n//# sourceURL=app-reise.js');
  assert.equal($('rRain').open, false);
  $('tripGo').click();
  await until(() => $('rRain').open);
  assert.match($('rRain').querySelector('.warn').textContent, /an 2 von 2 Tagen Regen/);
  $('checkin').value = day(40); $('checkout').value = day(43);
  $('checkin').dispatchEvent(new w.Event('change'));
  assert.equal($('rRain').querySelector('.warn'), null);
});

test('Wetter: Fehler des Dienstes wird gesagt, der Knopf bleibt nutzbar', dom, async () => {
  const w = await boot(u => /open-meteo/.test(u) ? json({}, 500) : undefined), $ = id => w.document.getElementById(id);
  $('tripGo').click();
  await until(() => /nicht erreichbar/.test($('tripOut').textContent));
  assert.equal($('tripGo').disabled, false);
});

test('Ereignisse: Fenster mit Jahreswechsel und Ostern, unbekannte Stadt still; Hinweis ohne Netzabfrage', dom, async () => {
  const w = await boot(), T = w.StayMatchTrip, $ = id => w.document.getElementById(id);
  assert.equal(T.easterSunday(2027), '2027-03-28');
  assert.deepEqual([...T.eventsIn(['berlin'], '2027-12-30', '2028-01-02')], ['Silvester']);
  assert.deepEqual([...T.eventsIn(['rom'], '2027-03-25', '2027-03-27')], ['Pasqua / Semana Santa']);
  assert.deepEqual([...T.eventsIn(['munich'], '2027-09-20', '2027-09-22')], ['Oktoberfest']);
  assert.deepEqual([...T.eventsIn(['barcelona'], '2027-03-07', '2027-03-07')], [], 'ohne Nacht nichts');
  assert.deepEqual([...T.eventsIn(['nirgendwo'], '2027-03-01', '2027-03-05')], []);
  $('checkin').value = '2027-02-26'; $('checkout').value = '2027-03-01';
  $('checkin').dispatchEvent(new w.Event('change'));
  assert.match($('tripEvents').textContent, /Mobile World Congress/);
  $('checkin').value = '2027-04-05'; $('checkout').value = '2027-04-08';
  $('checkin').dispatchEvent(new w.Event('change'));
  assert.equal($('tripEvents').hidden, true);
});

test('Feiertage: nur landesweite im Zeitraum; Ausfall wird gesagt, Wetter bleibt', dom, async () => {
  const list = [{ date: day(28), localName: 'Fiesta', global: true }, { date: day(29), localName: 'Nur regional', global: false }, { date: day(90), localName: 'Später', global: true }];
  let fail = false;
  const w = await boot(u => /open-meteo/.test(u) ? rainy : /date\.nager\.at/.test(u) ? json(list, fail ? 404 : 200) : undefined), $ = id => w.document.getElementById(id);
  $('checkin').value = day(27); $('checkout').value = day(31);
  $('checkin').dispatchEvent(new w.Event('change'));
  $('tripGo').click();
  await until(() => /Feiertage/.test($('tripOut').textContent));
  assert.match($('tripOut').textContent, /Feiertage: Fiesta \(/);
  assert.doesNotMatch($('tripOut').textContent, /Nur regional|Später/);
  assert.ok(w.requests.some(u => /PublicHolidays\/\d{4}\/ES$/.test(u)));
  assert.ok(!w.requests.some(u => /photon/.test(u)), 'bekanntes Land: keine Rückwärtssuche');
  fail = true; $('tripGo').click();
  await until(() => /nicht abrufbar/.test($('tripOut').textContent));
  assert.match($('tripOut').textContent, /°C/);
});

test('Land unbekannter Städte: Photon-Rückwärtssuche, ohne brauchbare Antwort Fehler', dom, async () => {
  let body = { features: [{ properties: { countrycode: 'dk' } }] };
  const w = await boot(u => /photon\.komoot\.io\/reverse/.test(u) ? json(body) : undefined), T = w.StayMatchTrip;
  const d = { q: 'aarhus@56.2,10.2', label: 'Aarhus', geo: { lat: 56.15, lon: 10.2 } };
  assert.equal(await T.countryOf(d), 'DK');
  body = { features: [] };
  await assert.rejects(() => T.countryOf(d));
});

test('Stadtvorschläge: nur für Unbekanntes, gebündelt nach der Tipp-Pause; Ausfall bleibt still', dom, async () => {
  let fail = false;
  const w = await boot(u => /photon\.komoot\.io\/api/.test(u) ? json({ features: [{ properties: { name: 'Aarhus', country: 'Dänemark' } }, { properties: {} }] }, fail ? 503 : 200) : undefined);
  const $ = id => w.document.getElementById(id), asked = () => w.requests.filter(u => /photon/.test(u));
  await until(() => $('cityList'));
  const type = v => { $('city').value = v; $('city').dispatchEvent(new w.Event('input')); };
  type('Aa'); type('Barc'); await tick(600);
  assert.equal(asked().length, 0, 'zu kurz oder vorab geladen: keine Anfrage');
  type('Aar'); type('Aarh'); await until(() => $('cityList').querySelector('[data-remote]'));
  assert.equal(asked().length, 1, 'nur die letzte Eingabe');
  assert.match(asked()[0], /q=Aarh&/);
  assert.equal($('cityList').querySelector('[data-remote]').value, 'Aarhus, Dänemark');
  type('Aarhus, Dänemark'); await tick(600);
  assert.equal(asked().length, 1, 'gewählter Vorschlag fragt nicht nach');
  fail = true; type('Odense'); await tick(600);
  assert.equal(asked().length, 2);
  assert.equal(w.errors.length, 0);
});

test('Grenze: nur Fläche mit gleichem Namen in der Nähe; ohne Treffer bleibt der Kreis, je Viertel eine Anfrage', dom, async () => {
  const w = await boot(u => /polygon_geojson/.test(u) ? json([]) : undefined), T = w.StayMatchTrip, d = w.document;
  const area = { name: 'Gràcia', lat: 41.40, lon: 2.157 };
  const geojson = { type: 'Polygon', coordinates: [] };
  const hit = { display_name: 'Gràcia, Barcelona', lat: '41.405', lon: '2.156', geojson };
  assert.equal(T.areaShape([hit], area), geojson);
  assert.equal(T.areaShape([{ ...hit, geojson: { type: 'Point' } }], area), null);
  assert.equal(T.areaShape([{ ...hit, display_name: 'Sarrià, Barcelona' }], area), null);
  assert.equal(T.areaShape([{ ...hit, lat: '42' }], area), null);
  assert.equal(T.areaShape({ error: 1 }, area), null);
  await until(() => d.querySelector('#results article button.shape'));
  const b = d.querySelector('#results article button.shape');
  b.click();
  await until(() => b.textContent === 'Keine Grenze in OSM');
  b.click(); await until(() => !b.disabled);
  assert.equal(w.requests.filter(u => /polygon_geojson/.test(u)).length, 1);
});
