// Unterkunft und Kosten im Viertel-Finder (IDEEN 286 bis 295): web/app-stay.js und web/stadtwerte.json
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');
const values = JSON.parse(fs.readFileSync(path.join(web, 'stadtwerte.json'), 'utf8'));

test('stadtwerte: jede Stadt aus cities.json hat Richtwerte', () => {
  const cities = Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'cities.json'), 'utf8')));
  for (const k of cities) {
    const c = values.cities[k];
    assert.ok(c, k);
    assert.ok(c.keys.includes(k) && c.beer[0] < c.beer[1] && c.meal[0] < c.meal[1] && c.hotel > 0, k);
  }
});

const { bootApp, until, search, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom fehlt' };
async function results(city = 'Wien', opt = {}) {
  const w = bootApp({ ...opt, fetch: async u => (u === '/stadtwerte.json' ? { ok: true, status: 200, json: async () => values } : undefined) });
  w.eval(fs.readFileSync(path.join(web, 'app-stay.js'), 'utf8') + '\n//# sourceURL=app-stay.js');
  if (opt.before) opt.before(w);
  await search(w, city);
  const $ = id => w.document.getElementById(id);
  await until(() => $('results').querySelector('article') && $('stayBox').textContent);
  return { w, $ };
}

test('286: Bier, Essen und Preis-Index der Stadt stehen unter den Ergebnissen', dom, async () => {
  const { w, $ } = await results();
  assert.match($('costIndex').textContent, /4 bis 6 €.*14 bis 20 €/s);
  assert.match($('costIndex').textContent, /Preis-Index \d+/);
  assert.deepStrictEqual(w.errors, []);
});

test('287: Wohnung oder Hotel rechnet Zimmer, Nächte und Schwelle', dom, async () => {
  const five = ['A', 'B', 'C', 'D', 'E'].map(name => ({ name, type: 'chill' }));
  const { w, $ } = await results('Wien', { storage: { sm_people: five } });
  const nights = w.SMApp.nights() || 1;
  assert.equal($('cmpHotel').value, '115');
  assert.ok($('cmpOut').textContent.includes('3 Doppelzimmer'));
  assert.ok($('cmpOut').textContent.includes(`${(3 * 115 * nights).toLocaleString('de')} €`));
  $('cmpFlat').value = '100'; $('cmpFlat').dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.match($('cmpOut').textContent, /Wohnung ist .* günstiger/);
});

const iso = days => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function setDates(w, from, to) {
  for (const [id, v] of [['checkin', iso(from)], ['checkout', iso(to)]]) { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); }
}
const links = w => [...w.document.querySelectorAll('#results a.btn')].map(a => new URL(a.href).searchParams);

test('290: Anreise in Kürze schaltet Last-Minute ein, der Airbnb-Link verlangt Sofortbuchung (abschaltbar)', dom, async () => {
  const { w, $ } = await results();
  setDates(w, 2, 5);
  assert.match($('lastMinute').textContent, /in 2 Tagen/);
  assert.ok(links(w).length && links(w).every(q => q.get('ib') === 'true'));
  $('lmInstant').checked = false; $('lmInstant').dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.ok(links(w).every(q => !q.has('ib')));
  setDates(w, 60, 63);
  assert.equal($('lastMinute'), null);
});

test('292: Regeln und Touristensteuer der Stadt; jede Stadt hat eine Regel auf Deutsch und Englisch', dom, async () => {
  for (const [k, c] of Object.entries(values.cities)) assert.ok(c.rule.de && c.rule.en && (c.tax === null || c.tax.pp > 0 || c.tax.pct > 0), k);
  const { $ } = await results();
  assert.match($('localRules').textContent, /Wohnzonen/);
  assert.match($('localRules').textContent, /etwa 5 % vom Unterkunftspreis/);
});

test('293: Touristensteuer zählt erst mit Haken, dann sinkt der Höchstpreis im Airbnb-Link', dom, async () => {
  const two = [{ name: 'A', type: 'chill' }, { name: 'B', type: 'chill' }];
  const { w, $ } = await results('Wien', { storage: { sm_people: two } });
  setDates(w, 60, 63);
  $('budgetMode').value = 'total'; $('budgetMode').dispatchEvent(new w.Event('change', { bubbles: true }));
  $('budget').value = '630'; $('budget').dispatchEvent(new w.Event('input', { bubbles: true })); $('budget').dispatchEvent(new w.Event('change', { bubbles: true }));
  await until(() => links(w)[0].get('price_max') === '210');
  assert.equal($('taxOn').checked, false);
  $('taxOn').checked = true; $('taxOn').dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.ok(links(w).every(q => q.get('price_max') === '200'), '630 / 1,05 / 3 Nächte');
  assert.match($('taxOut').textContent, /etwa 30 €.*bleiben 600 €/);
});

test('294: Landung plus Weg ergibt die Ankunft, mit Hinweis bei früh und spät; sie geht ans Plugin', dom, async () => {
  const { w, $ } = await results('Wien', { before: w => { w.document.documentElement.dataset.staymatchExtension = '1'; } });
  const set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event('change', { bubbles: true })); };
  set('flightLand', '10:00');
  assert.match($('arrivalOut').textContent, /11:00.*ab 15 Uhr/);
  set('flightLand', '23:30');
  assert.match($('arrivalOut').textContent, /00:30.*spät/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_trip')).arrival, '00:30');
});

test('295: späte Ankunft verlangt Self-Check-in im Airbnb-Link (abschaltbar), frühe nicht', dom, async () => {
  const { w, $ } = await results();
  const set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event('change', { bubbles: true })); };
  const self = () => links(w).map(q => q.getAll('amenities[]').includes('51'));
  set('flightLand', '21:30');
  assert.ok(self().every(Boolean));
  $('selfOnly').checked = false; $('selfOnly').dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.ok(!self().some(Boolean));
  set('flightLand', '12:00');
  assert.equal($('selfOnly'), null);
  assert.ok(!self().some(Boolean));
});

test('Trusted Types: die Policy lässt alle Abschnitte unverändert', dom, async () => {
  const { html } = require('../web/tt.js');
  const { w, $ } = await results();
  setDates(w, 1, 4);
  $('flightLand').value = '23:00'; $('flightLand').dispatchEvent(new w.Event('change', { bubbles: true }));
  w.SMApp.run(); await until(() => $('selfOnly') && $('taxBox') && $('lastMinute'));
  assert.equal(html($('stayBox').innerHTML), $('stayBox').innerHTML);
});
