// Reisezeit prüfen (web/app-trip.js): Wetter. Ohne Netz, fetch ist nachgestellt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, hasDom, web } = require('./helpers/app-dom.js');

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

test('Wetter: Fehler des Dienstes wird gesagt, der Knopf bleibt nutzbar', dom, async () => {
  const w = await boot(u => /open-meteo/.test(u) ? json({}, 500) : undefined), $ = id => w.document.getElementById(id);
  $('tripGo').click();
  await until(() => /nicht erreichbar/.test($('tripOut').textContent));
  assert.equal($('tripGo').disabled, false);
});
