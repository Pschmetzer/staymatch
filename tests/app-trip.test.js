// „Vor Ort“ (IDEEN 267–276): web/app-trip.js und web/reisewissen.json
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, search, hasDom, web } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom nicht installiert (npm install --prefix tests)' };

const wissen = JSON.parse(fs.readFileSync(path.join(web, 'reisewissen.json'), 'utf8'));
const boot = ({ fetch: own, ...opt } = {}) => {
  const w = bootApp({ ...opt, fetch: async (u, o) => {
    if (u.endsWith('/reisewissen.json')) return { ok: true, status: 200, json: async () => wissen };
    return own && own(u, o);
  } });
  w.eval(fs.readFileSync(path.join(web, 'app-trip.js'), 'utf8') + '\n//# sourceURL=app-trip.js');
  return w;
};
const $ = (w, id) => w.document.getElementById(id);
const open = (w, id) => { $(w, id).open = true; $(w, id).dispatchEvent(new w.Event('toggle')); };

test('267: jede Vorab-Stadt hat ein Land, jede Sprache alle Sätze', () => {
  const index = require('../web/data/index.json');
  for (const key of Object.keys(index)) assert.ok(wissen.countries[wissen.cities[key]], key);
  for (const c of Object.values(wissen.countries)) assert.equal(wissen.languages[c.lang].phrases.length, wissen.meaning.length, c.lang);
});

test('267: Spickzettel folgt der Stadt, nennt die Gruppengröße und lädt erst beim Aufklappen', dom, async () => {
  const w = boot();
  await search(w, 'Barcelona');
  assert.equal($(w, 'trip').hidden, false);
  assert.ok(!w.requests.some(u => u.includes('reisewissen')));
  open(w, 'tripTalk');
  await until(() => /Una mesa para \d+, por favor/.test($(w, 'tripPhrases').textContent));
  assert.equal($(w, 'tripCountry').value, 'es');
  $(w, 'tripCountry').value = 'it'; $(w, 'tripCountry').dispatchEvent(new w.Event('change'));
  await until(() => /Il conto/.test($(w, 'tripPhrases').textContent));
  assert.deepEqual(w.errors, []);
});

test('268: jedes Land hat Trinkgeld- und Benimm-Regeln in beiden Sprachen', () => {
  for (const cc of Object.keys(wissen.countries)) assert.ok(wissen.tips[cc].length >= 2 && wissen.tips[cc].every(x => x.length === 2 && x[0] && x[1]), cc);
});

test('268: Regeln zum Land der Stadt', dom, async () => {
  const w = boot();
  await search(w, 'Prag');
  open(w, 'tripTips');
  await until(() => /Kronen/.test($(w, 'tripTipsBody').textContent));
  assert.deepEqual(w.errors, []);
});

test('269: Suchlinks mit Stadt und Zeitraum, ohne Abruf', dom, async () => {
  const w = boot();
  await search(w, 'Berlin');
  $(w, 'checkin').value = '2027-05-07'; $(w, 'checkout').value = '2027-05-10'; $(w, 'checkout').dispatchEvent(new w.Event('change'));
  const links = [...$(w, 'tripEvents').querySelectorAll('a')];
  assert.equal(links.length, 4);
  assert.match(decodeURIComponent(links[3].href), /duckduckgo\.com\/\?q=Fußballspiele Berlin 7\. Mai 2027 – 10\. Mai 2027/);
  assert.ok(!w.requests.some(u => u.includes('duckduckgo')));
  assert.deepEqual(w.errors, []);
});

const places = (answers, asked) => async (u, o) => {
  if (!/interpreter/.test(u)) return;
  asked.push(decodeURIComponent(o.body));
  return { ok: true, status: 200, json: async () => ({ elements: answers }) };
};
const press = (w, kind) => $(w, 'tripKinds').querySelector(`[data-kind="${kind}"]`).click();

test('270: Happy Hour wird erst auf Knopfdruck abgefragt; Texte aus den Daten bleiben Text', dom, async () => {
  const asked = [];
  const w = boot({ fetch: places([{ lat: 52.52, lon: 13.4, tags: { name: '<img src=x>', happy_hours: 'Mo-Fr 17:00-19:00', website: 'javascript:alert(1)' } }, { lat: 52.52, lon: 13.4, tags: {} }], asked) });
  await search(w, 'Berlin');
  assert.equal(asked.length, 0);
  press(w, 'happy');
  await until(() => /^1 Orte im Umkreis von 1.5 km/.test($(w, 'tripMsg').textContent));
  assert.match(asked[0], /nwr\["happy_hours"\]\(around:1500,/);
  assert.match($(w, 'tripList').textContent, /<img src=x>.*Happy Hour: Mo-Fr 17:00-19:00/);
  assert.equal($(w, 'tripList').querySelector('img'), null);
  assert.ok(![...$(w, 'tripList').querySelectorAll('a')].some(a => a.href.startsWith('javascript')));
  assert.deepEqual(w.errors, []);
});

test('270: Serverfehler wird gemeldet', dom, async () => {
  const w = boot({ fetch: async u => (/interpreter/.test(u) ? { ok: false, status: 504 } : undefined) });
  await search(w, 'Berlin');
  press(w, 'happy');
  await until(() => /konnten nicht geladen/.test($(w, 'tripMsg').textContent));
});

test('271: Suche „fun“ fragt die passenden OSM-Merkmale ab', dom, async () => {
  const asked = [];
  const w = boot({ fetch: places([{ lat: 52.52, lon: 13.4, tags: { name: 'Ort A' } }], asked) });
  await search(w, 'Berlin');
  press(w, 'fun');
  await until(() => /Ort A/.test($(w, 'tripList').textContent));
  assert.match(asked[0], /\["amenity"="karaoke_box"\]\(around:3000,/);
  assert.deepEqual(w.errors, []);
});

test('272: Suche „spa“ fragt die passenden OSM-Merkmale ab', dom, async () => {
  const asked = [];
  const w = boot({ fetch: places([{ lat: 52.52, lon: 13.4, tags: { name: 'Ort A' } }], asked) });
  await search(w, 'Berlin');
  press(w, 'spa');
  await until(() => /Ort A/.test($(w, 'tripList').textContent));
  assert.match(asked[0], /\["leisure"~"\^\(spa\|sauna\)\$"\]\(around:5000,/);
  assert.deepEqual(w.errors, []);
});

test('273: Suche „stadium“ fragt die passenden OSM-Merkmale ab', dom, async () => {
  const asked = [];
  const w = boot({ fetch: places([{ lat: 52.52, lon: 13.4, tags: { name: 'Ort A' } }], asked) });
  await search(w, 'Berlin');
  press(w, 'stadium');
  await until(() => /Ort A/.test($(w, 'tripList').textContent));
  assert.match(asked[0], /\["leisure"="stadium"\]\(around:10000,/);
  assert.ok(decodeURIComponent($(w, 'tripMore').querySelector('a').href).includes('Stadiontour Berlin'));
  assert.deepEqual(w.errors, []);
});

test('274: Suche „food“ fragt die passenden OSM-Merkmale ab', dom, async () => {
  const asked = [];
  const w = boot({ fetch: places([{ lat: 52.52, lon: 13.4, tags: { name: 'Ort A' } }], asked) });
  await search(w, 'Berlin');
  press(w, 'food');
  await until(() => /Ort A/.test($(w, 'tripList').textContent));
  assert.match(asked[0], /\["amenity"="cooking_school"\]\(around:5000,/);
  assert.ok(decodeURIComponent($(w, 'tripMore').querySelector('a').href).includes('Food-Tour und Kochkurs Berlin'));
  assert.deepEqual(w.errors, []);
});

test('275: Suche „boat“ fragt die passenden OSM-Merkmale ab', dom, async () => {
  const asked = [];
  const w = boot({ fetch: places([{ lat: 52.52, lon: 13.4, tags: { name: 'Ort A' } }], asked) });
  await search(w, 'Berlin');
  press(w, 'boat');
  await until(() => /Ort A/.test($(w, 'tripList').textContent));
  assert.match(asked[0], /\["amenity"~"\^\(boat_rental\|dive_centre\)\$"\]\(around:10000,/);
  assert.ok(decodeURIComponent($(w, 'tripMore').querySelector('a').href).includes('Bootstour Berlin'));
  assert.deepEqual(w.errors, []);
});

const routes = list => list.map(tags => ({ type: 'relation', tags }));
test('276: nur Nachtlinien, je Stadt am Namen oder Zahlenkreis erkannt', dom, async () => {
  for (const [city, list, want] of [
    ['Berlin', [{ ref: 'N40' }, { ref: '100' }, { ref: 'M10', by_night: 'yes' }, { ref: '912', name: 'Bus 912: Nachtigallstraße' }], 'M10, N40.'],
    ['Prag', [{ ref: '907' }, { ref: '91' }, { ref: '22' }], '91, 907.'],
  ]) {
    const asked = [];
    const w = boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }] }, fetch: places(routes(list), asked) });
    await search(w, city);
    $(w, 'tripNightGo').click();
    await until(() => /Nachtlinien im Umkreis/.test($(w, 'tripNightOut').textContent));
    assert.ok($(w, 'tripNightOut').textContent.includes(`: ${want} Wichtig für Lena.`), $(w, 'tripNightOut').textContent);
    assert.match(asked[0], /rel\(bn\.s\)\["type"="route"\]/);
    assert.deepEqual(w.errors, []);
  }
});

test('276: ohne Nachtlinie steht das da', dom, async () => {
  const w = boot({ fetch: places(routes([{ ref: '100' }]), []) });
  await search(w, 'Berlin');
  $(w, 'tripNightGo').click();
  await until(() => /keine Nachtlinie zu erkennen/.test($(w, 'tripNightOut').textContent));
});
