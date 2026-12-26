// R6-243 bis R6-252
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, search, until, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom nicht installiert (npm install --prefix tests)' };
const fire = (w, el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));

test('R6-243: Ziehen am Regler speichert erst beim Loslassen', dom, () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'A', type: 'chill' }], sm_fair: 0.6 } });
  w.document.querySelector('#people .tunebtn').click();
  const fair = w.document.getElementById('fair'), r = w.document.querySelector('#people input[type=range]');
  const before = w.localStorage.getItem('sm_people');
  fair.value = 20; fire(w, fair, 'input');
  r.value = -7; fire(w, r, 'input');
  assert.equal(w.localStorage.getItem('sm_fair'), '0.6');
  assert.equal(w.localStorage.getItem('sm_people'), before);
  fire(w, fair, 'change'); fire(w, r, 'change');
  assert.equal(w.localStorage.getItem('sm_fair'), '0.2');
  assert.equal(JSON.parse(w.localStorage.getItem('sm_people'))[0].custom[r.dataset.k], -0.7);
});

test('R6-245: kein festes sanftes Scrollen mehr', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../web/app.js'), 'utf8');
  assert.doesNotMatch(src, /behavior: 'smooth'/);
});

test('R6-246: fehlende Stadt markiert und fokussiert das Feld, Tippen hebt es auf', dom, () => {
  const w = bootApp(), city = w.document.getElementById('city');
  w.document.getElementById('go').click();
  assert.equal(city.getAttribute('aria-invalid'), 'true');
  assert.equal(city.getAttribute('aria-describedby'), 'errMsg');
  assert.equal(w.document.activeElement, city);
  city.value = 'W'; fire(w, city, 'input');
  assert.equal(city.getAttribute('aria-invalid'), 'false');
  assert.equal(city.hasAttribute('aria-describedby'), false);
});

test('R6-248: Handy bekommt zusätzlich einen Link zur Karten-App, der Rechner nicht', dom, async () => {
  for (const [ua, want] of [['Mozilla/5.0 (Linux; Android 15)', /^geo:[\d.]+,[\d.]+\?q=[\d.]+,[\d.]+\(.+\)$/], ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', /^https:\/\/maps\.apple\.com\/\?ll=[\d.]+,[\d.]+&q=./], ['Mozilla/5.0 (Windows NT 10.0)', null]]) {
    const w = bootApp({ beforeScripts: x => Object.defineProperty(x.navigator, 'userAgent', { get: () => ua }) });
    await search(w, 'Wien');
    const a = w.document.querySelector('#results .actions a[aria-label*="Karten-App"]');
    if (want) assert.match(a.getAttribute('href'), want); else assert.equal(a, null);
  }
});

test('R6-249: jede Kategorie hat eine eigene Form, auch in der Legende', dom, () => {
  const w = bootApp(), keys = Object.keys(w.StayMatch.CATEGORIES);
  const shapes = keys.map(k => JSON.stringify(w.SMMap.shape(k)));
  assert.equal(new Set(shapes).size, keys.length);
  for (const k of keys) assert.match(w.SMMap.icon(k), /^<svg [^>]*aria-hidden="true"><path d="M[-\d. L]+Z"/);
});

test('R6-251: die Punkte verteilen sich auf alle Viertel und Kategorien, nächste zuerst', dom, () => {
  const w = bootApp();
  const areas = [{ lat: 48.2, lon: 16.3 }, { lat: 48.2, lon: 16.4 }];
  const at = (a, m, cat) => ({ lat: a.lat + m / 111320, lon: a.lon, cat, m });
  // Datenreihenfolge: erst viele Restaurants am ersten Viertel (ferne zuerst), dann wenige andere
  const pois = [...Array.from({ length: 50 }, (_, i) => at(areas[0], 500 - i * 10, 'food')), at(areas[1], 100, 'food'), at(areas[1], 20, 'party'), at({ lat: 49, lon: 16 }, 0, 'food')];
  const { dots, cnt } = w.SMMap.pick(pois, areas, 800, ['food', 'party'], 4);
  assert.deepEqual({ ...cnt }, { food: 51, party: 1 });
  assert.deepEqual(Array.from(dots, p => `${p.cat} ${p.m}`), ['food 10', 'food 100', 'party 20', 'food 20']);
});
