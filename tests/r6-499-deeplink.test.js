// R6-499: Rundlauf Startseite → App: der Schnellstart baut /app?c=…&i=…&o=…&n=…, app.js liest es wieder ein.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootHome, fill, hasDom } = require('./helpers/startseite.js');
const { bootApp } = require('./helpers/app-dom.js');

const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const deepLink = (file, values) => {
  const w = bootHome(file);
  fill(w, values);
  const links = [...w.document.querySelectorAll('a[data-app]')].map((a) => a.getAttribute('href').replace(/#city$/, '')); // #city: nur der Fokus, keine Angabe
  assert.ok(links.length > 0);
  assert.equal(new Set(links).size, 1, 'alle Viertel-Finder-Links tragen dieselben Angaben');
  return links[0];
};
const open = (href) => {
  const w = bootApp({ url: 'http://localhost' + href });
  const val = (id) => w.document.getElementById(id).value;
  const people = JSON.parse(w.localStorage.getItem('sm_people') || 'null');
  return { w, val, people };
};

for (const file of ['index.html', 'en.html']) {
  test(`${file}: Umlaut-Stadt, Datum und Gästezahl kommen in der App an`, { skip: !hasDom }, () => {
    const i = day(30), o = day(33);
    for (const city of ['Zürich', 'A Coruña', 'Köln & Umgebung #1']) {
      const href = deepLink(file, { query: city, checkin: i, checkout: o, adults: '3' });
      assert.match(href, file === 'en.html' ? /^\/en\/app\?/ : /^\/app\?/); // R7-230: Englisch führt auf /en/app
      const { w, val, people } = open(href);
      assert.equal(val('city'), city);
      assert.equal(val('checkin'), i);
      assert.equal(val('checkout'), o);
      assert.equal(people.length, 3);
      assert.equal(w.location.search, '?c=' + encodeURIComponent(city), 'nur die Stadt bleibt in der Adresse');
      assert.deepEqual(w.errors, []);
    }
  });
}

test('Abreise vor Anreise geht nicht mit in den Link', { skip: !hasDom }, () => {
  const href = deepLink('index.html', { query: 'Rom', checkin: day(30), checkout: day(28) });
  const q = new URLSearchParams(href.split('?')[1]);
  assert.equal(q.get('i'), day(30));
  assert.equal(q.get('o'), null);
});

test('App ignoriert ungültige Datumsangaben und Gästezahlen', { skip: !hasDom }, () => {
  const normal = open('/app');
  const dates = [normal.val('checkin'), normal.val('checkout')];
  const bad = [
    `i=${day(-10)}&o=${day(-7)}`, // Vergangenheit
    `i=${day(33)}&o=${day(30)}`, // Abreise vor Anreise
    `i=${day(30)}&o=${day(30)}`,
    'i=morgen&o=2030-13',
    `i=${day(30)}`, // nur ein Datum
  ];
  for (const b of bad) {
    const r = open(`/app?c=Rom&${b}`);
    assert.equal(r.val('city'), 'Rom', b);
    assert.deepEqual([r.val('checkin'), r.val('checkout')], dates, b);
  }
  for (const n of ['0', '1', '-3', '17', '99', 'abc']) {
    const r = open(`/app?c=Rom&n=${n}`);
    assert.equal(r.people.length, 1, `n=${n}`);
    assert.deepEqual(r.w.errors, []);
  }
  assert.equal(open('/app?c=Rom&n=16').people.length, 16);
});
