// Extras für die Gruppe (I-787 bis I-808): Rechnungen und Panels, ohne Netz (Städtedaten aus web/).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, search, until, web } = require('./helpers/app-dom');
const X = require('../web/app-reise.js');
const P = require('../web/plan.js');
const dom = { skip: !hasDom && 'jsdom fehlt' };
const read = f => fs.readFileSync(path.join(web, f), 'utf8');
const twins = JSON.parse(read('twins.json')).cities;

// jsdom zeichnet nicht: Canvas nachstellen und die Texte mitschreiben
const fakeCanvas = w => {
  const texts = [];
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({ measureText: () => ({ width: 10 }), fillText: x => texts.push(x) }, { get: (o, k) => o[k] || (() => {}), set: () => true });
  w.HTMLCanvasElement.prototype.toBlob = cb => cb(new w.Blob(['x'], { type: 'image/png' }));
  const shared = [];
  w.navigator.canShare = () => true;
  w.navigator.share = async d => shared.push(d);
  return { texts, shared };
};

async function boot(o = {}) {
  const w = bootApp({ ...o, fetch: async u => (u.endsWith('twins.json') ? { ok: true, json: async () => JSON.parse(read('twins.json')) } : undefined) });
  for (const f of ['plan.js', 'gruppe.js', 'app-reise.js']) w.eval(read(f));
  return w;
}
const $ = (w, s) => w.document.querySelector(s);
const change = (w, node, value) => { node.value = value; node.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('Zwilling: dasselbe Profil findet sich selbst, weit Entferntes gilt nicht als ähnlich', () => {
  const [name, ...v] = twins.berlin.areas.find(a => a[1] > 3 && a[2] > 20);
  const counts = Object.fromEntries(P.TWIN_CATS.map((k, i) => [k, v[i]]));
  const hit = X.twinOf(counts, 800, twins.berlin, twins);
  assert.equal(hit.d, 0);
  assert.deepEqual(hit.there, twins.berlin.areas.find(a => a[0] === hit.name).slice(1), name);
  assert.deepEqual(X.profileAt({ food: 40 }, 1600)[1], 10); // doppelter Umkreis = vierfache Fläche
  assert.equal(X.twinOf({ party: 9e6 }, 800, twins.berlin, twins), null);
});

test('Zwilling: nach der Wahl der eigenen Stadt steht der Vergleich auf den Karten', dom, async () => {
  const w = await boot();
  await search(w, 'Rom');
  assert.equal($(w, '.xtwin'), null);
  $(w, '#xTwin select').dispatchEvent(new w.Event('focus'));
  await until(() => $(w, '#xTwin select').options.length > 10);
  change(w, $(w, '#xTwin select'), 'berlin');
  await until(() => $(w, '.xtwin'));
  assert.match($(w, '.xtwin').textContent, /Berlin/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_home')), 'berlin');
});

test('Heimat-Eichung: Barviertel macht Party wichtig, stilles Viertel stört Party', () => {
  const home = { name: 'H', areas: [['Laut', 50, 50, 1, 0, 0, 0, 5], ['Mitte', 10, 20, 10, 1, 1, 1, 5], ['Leise', 0, 2, 60, 0, 0, 0, 5]] };
  const loud = X.homeWeights('Laut', home), calm = X.homeWeights('Leise', home);
  assert.ok(loud.party === 1 && loud.clubs === 1 && calm.party < 0 && calm.chill === 1, JSON.stringify([loud, calm]));
  assert.equal(X.homeWeights('gibt es nicht', home), null);
});

test('Heimat-Eichung: setzt die Regler der gewählten Person', dom, async () => {
  const w = await boot({ storage: { sm_people: [{ name: 'Lena', type: 'chill' }, { name: 'Tom', type: 'chill' }], sm_home: '"berlin"' } });
  const d = $(w, '#xHome'); d.open = true; d.dispatchEvent(new w.Event('toggle'));
  await until(() => d.querySelectorAll('input').length === 2);
  d.querySelectorAll('input')[1].value = twins.berlin.areas[0][0];
  d.querySelectorAll('button')[1].click();
  const ppl = JSON.parse(w.localStorage.getItem('sm_people'));
  assert.equal(ppl[0].custom, undefined);
  assert.ok(Object.values(ppl[1].custom).some(x => x > 0));
});

test('Geheime Wünsche: erst ab zwei, nur Gruppenwerte, Eingaben verschwinden', dom, async () => {
  const w = await boot();
  await search(w, 'Rom');
  const d = $(w, '#xSecret'), [save, show] = d.querySelectorAll('button'), name = d.querySelector('input');
  assert.equal(show.disabled, true);
  for (const [n, type] of [['Lena', 'party'], ['Tom', 'chill']]) {
    name.value = n; d.querySelector('select').value = type; save.click();
    assert.equal(name.value, '');
    assert.equal(d.querySelector('select').selectedIndex, 0);
  }
  show.click();
  assert.equal(d.querySelectorAll('ol li').length, 5);
  assert.doesNotMatch(d.textContent, /Lena|Tom/);
  assert.doesNotMatch(JSON.stringify({ ...w.localStorage }), /Lena|Tom/);
});

test('Joker: eine Person, ein Viertel', () => {
  const one = X.playJoker([], 'Lena', 'a@1', 'A');
  assert.equal(one.length, 1);
  assert.equal(X.playJoker(one, 'Lena', 'b@1', 'B'), null);
  assert.equal(X.playJoker(one, 'Tom', 'a@1', 'A'), null);
  assert.equal(X.playJoker(one, 'Tom', 'b@1', 'B').length, 2);
});

test('Joker: gestrichenes Viertel verschwindet, die Person hat keinen mehr, zurücknehmen bringt es wieder', dom, async () => {
  const w = await boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] } });
  await search(w, 'Rom');
  const names = () => [...w.document.querySelectorAll('#results article h3, #results article h2')].map(x => x.textContent);
  const first = names()[0];
  $(w, '#area-0 .xjoker button').click();
  await until(() => !names().includes(first) && !$(w, '#xJoker').hidden);
  assert.match($(w, '#xJoker').textContent, /Lena/);
  assert.deepEqual([...$(w, '#area-0 .xjoker select').options].map(o => o.value), ['Tom']);
  $(w, '#xJoker button').click();
  await until(() => names().includes(first));
  assert.equal($(w, '#xJoker').hidden, true);
});

test('Frist: nur echte Daten, gilt bis Tagesende', () => {
  assert.equal(X.deadlineOf('#p=abc&bis=2027-01-08'), '2027-01-08');
  for (const bad of ['#bis=2027-02-30', '#bis=morgen', '#t=x', '#bis=<img>']) assert.equal(X.deadlineOf(bad), '');
  assert.deepEqual(X.timeLeft('2027-01-08', new Date(2027, 0, 6, 22, 0, 0)), { over: false, days: 2, hours: 1, minutes: 59 });
  assert.equal(X.timeLeft('2027-01-08', new Date(2027, 0, 9)).over, true);
  assert.equal(X.timeLeft('', new Date()), null);
});

test('Frist: aus dem Wunsch-Link gelesen, Countdown sichtbar, wandert in den nächsten Link', dom, async () => {
  const w = await boot({ url: 'http://localhost/app#p=eyJuIjoiVG9tIiwidCI6ImNoaWxsIn0&bis=2099-01-08' });
  assert.equal($(w, '#xDeadline').hidden, false);
  assert.match($(w, '#xDeadline').textContent, /Bitte bis .*8\. Januar.* noch \d+ Tg/);
  assert.equal(w.SMDeadline.suffix(), '&bis=2099-01-08');
  let copied = '';
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async x => { copied = x; } }, configurable: true });
  $(w, '#grpCopy').click();
  await until(() => copied);
  assert.match(copied, /#p=[\w-]+&bis=2099-01-08$/);
  change(w, $(w, '#xUntil'), '');
  assert.equal($(w, '#xDeadline').hidden, true);
});

test('Wer passt wohin: je Person das eigene beste Viertel', () => {
  const area = (name, scores, total) => ({ name, group: { scores, total } });
  const list = [area('A', [90, 10], 50), area('B', [20, 80], 60), area('C', [90, 80], 85)];
  assert.deepEqual(X.favourites(list, [{ name: 'L' }, { name: 'T' }]), [{ name: 'L', area: 'C', score: 90 }, { name: 'T', area: 'C', score: 80 }]);
  assert.deepEqual(X.favourites([], [{ name: 'L' }]), []);
});

test('Wer passt wohin: Bild mit allen Namen wird geteilt', dom, async () => {
  const w = await boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] } });
  const c = fakeCanvas(w);
  await search(w, 'Rom');
  $(w, '#xWho button').click();
  await until(() => c.shared.length);
  assert.equal(c.shared[0].files[0].name, 'staymatch-wer-passt-wohin.png');
  assert.ok(c.texts.includes('Lena') && c.texts.includes('Tom'), c.texts.join());
});

test('Playlist: Stimmung aus dem stärksten Wert, Link auf die Playlist-Suche', () => {
  assert.equal(X.moodOf({ party: 0.9, chill: 0.2 }), 'party');
  assert.equal(X.moodOf({}), 'chill');
  assert.equal(X.playlistUrl('arts', 'Rom, Italien'), 'https://open.spotify.com/search/indie%20Rom/playlists');
});

test('Playlist: jede Karte hat den Link', dom, async () => {
  const w = await boot();
  await search(w, 'Rom');
  const links = w.document.querySelectorAll('#results .xplay a');
  assert.equal(links.length, w.document.querySelectorAll('#results article').length);
  assert.match(links[0].href, /^https:\/\/open\.spotify\.com\/search\/.*Rom\/playlists$/);
});

test('Sticker: Figur und Name je Typ; eigene Typen oder alle als PNG', dom, async () => {
  assert.deepEqual(X.stickerOf('👨‍👩‍👧 Familie'), { figure: '👨‍👩‍👧', name: 'Familie' });
  const w = await boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] } });
  const c = fakeCanvas(w);
  const [mine, all] = w.document.querySelectorAll('#xStickers button');
  mine.click();
  await until(() => c.shared.length === 1);
  assert.deepEqual(Array.from(c.shared[0].files, f => f.name), ['staymatch-sticker-party.png', 'staymatch-sticker-chill.png']);
  all.click();
  await until(() => c.shared.length === 2);
  assert.equal(c.shared[1].files.length, Object.keys(w.StayMatch.PRESETS).length);
});
