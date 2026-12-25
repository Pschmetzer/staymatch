// R6-203 bis R6-212: Gruppe, Scoring, Favoriten, Teilen-Link
const test = require('node:test');
const assert = require('node:assert');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const norm = o => ({ ...Object.fromEntries(Object.keys(SM.CATEGORIES).map(k => [k, 0])), ...o });
const who = (name, type, extra) => ({ name, type, ...extra });

test('R6-203: ab 10 Personen zählen die zwei schwächsten, darunter die eine', () => {
  const party = who('Tom', 'x', { w: { party: 1 } }), chill = who('A', 'x', { w: { chill: 1 } });
  const n = norm({ chill: 1 }); // Tom 0, alle anderen 100
  const nine = SM.groupScore(n, [party, ...Array(8).fill(chill)], 1);
  assert.equal(nine.total, 0);
  const ten = SM.groupScore(n, [party, ...Array(9).fill(chill)], 1);
  assert.equal(ten.total, 50);
  assert.equal(ten.min, 0, 'min bleibt der wirklich schwächste Wert (Begründungstexte)');
});

test('R6-204: „ohne Tom“ sieht auch Viertel, die nur Toms Veto ausschließt', () => {
  const counts = party => ({ party, chill: 0 });
  const quiet = { name: 'Ruhig', norm: norm({ sights: 0.6 }), counts: counts(0) };
  const bars = { name: 'Bars', norm: norm({ sights: 1, party: 1 }), counts: counts(100) };
  const ppl = [who('Lena', 'sights'), who('Tom', 'sights', { veto: ['party'] })];
  const out = SM.whatIfWithout([quiet, bars], ppl, 0.6, quiet);
  assert.deepEqual(out.map(x => [x.name, x.area]), [['Tom', 'Bars']]);
});

test('R6-205: „Beste Wahl für {Typ}“ nur für Personen, die den Typ noch haben', () => {
  const area = (name, total, scores) => ({ name, group: { total, scores }, nearest: {}, norm: norm({}) });
  const ranked = [area('A', 90, [50, 50]), area('B', 40, [90, 10])];
  const texts = ppl => SM.awards(ranked, ppl)[1].join(' ');
  assert.match(texts([who('a', 'party'), who('b', 'chill')]), /Party/);
  assert.match(texts([who('a', 'party'), who('b', 'chill', { custom: { food: 1 } })]), /Party/);
  assert.doesNotMatch(texts([who('a', 'party', { custom: { food: 1 } }), who('b', 'chill')]), /Party/);
  assert.doesNotMatch(texts([who('a', 'party', { type2: 'sights' }), who('b', 'chill')]), /Party/);
  assert.match(texts([who('a', SM.typePerson('quiet').type, SM.typePerson('quiet')), who('b', 'party')]), /Ruhig/);
});

test('R6-206: ÖPNV-Wert folgt der Entfernung zur nächsten Station, nicht der Anzahl', () => {
  const at = m => ({ lat: 48 + m / 111195, lon: 2, cat: 'transit' });
  const score = pois => SM.scoreAreas([{ name: 'x', lat: 48, lon: 2 }], pois)[0].norm.transit;
  assert.equal(score([at(150)]), 1);
  assert.equal(score([at(300)]), 1);
  assert.ok(Math.abs(score(Array(6).fill(at(750))) - 0.5) < 0.01);
  assert.equal(score([at(1300)]), 0);
  assert.equal(score([]), 0);
});

test('R6-209: Namen wie Objekt-Eigenschaften bleiben gewöhnliche Daten', () => {
  assert.equal(SM.cityCountry('constructor'), null);
  assert.equal(SM.cleanPerson({ name: 'x', type: 'chill', veto: ['constructor', '__proto__'] }).veto, undefined);
  const v = SM.cleanVotes(JSON.parse('{"__proto__":["A@1.0000"],"constructor":["B@1.0000"]}'));
  assert.deepEqual(Object.keys(v), ['__proto__', 'constructor']);
});

const { bootApp, search, until, tick, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };

// Ort ohne Vorab-Datei: Nominatim und Overpass aus dem Test
function fakeOsm() {
  const C = globalThis.StayMatchCore;
  const row = o => C.FIELDS.map(f => o[f] ?? '').join('\t');
  const rows = [];
  for (const [i, name] of ['Alfa', 'Beta'].entries()) {
    const lat = 37.39 + i * 0.02, lon = -5.99;
    rows.push(row({ lat, lon, place: 'suburb', name }));
    for (let j = 0; j < 15; j++) rows.push(row({ lat: lat + j * 0.0002, lon, name: `M${i}-${j}`, tourism: 'museum' }));
  }
  const csv = ['@lat\t@lon', ...rows].join('\n');
  return async u => {
    if (u.includes('nominatim')) { const hit = [{ lat: '37.39', lon: '-5.99', display_name: 'Sevilla, España', boundingbox: ['37.3', '37.5', '-6.1', '-5.9'], importance: 0.7 }]; return { ok: true, status: 200, json: async () => hit, text: async () => JSON.stringify(hit) }; }
    if (u.includes('interpreter')) return { ok: true, status: 200, text: async () => csv };
  };
}

test('R6-208: zwei Schreibweisen derselben Stadt teilen sich die Favoriten', dom, async () => {
  const w = bootApp({ fetch: fakeOsm() });
  await search(w, 'Sevilla');
  w.document.querySelector('button[data-fav]').click();
  await search(w, 'sevilla, spanien');
  await tick(50);
  assert.equal(w.document.getElementById('favCount').textContent, '1');
  assert.deepEqual(Object.keys(JSON.parse(w.localStorage.getItem('sm_fav'))), ['sevilla@37.4,-6.0']);
  assert.equal(w.document.getElementById('stale').hidden, true);
});

test('R6-210: Favoriten reisen im Link mit, ohne die eigenen zu überschreiben', () => {
  const st = { c: 'Wien', fairness: 0.6, people: [who('A', 'party')], wishes: [], favs: ['Neubau@48.2030', 'x'.repeat(200)], anon: true };
  assert.deepEqual(SM.shareDecode(SM.shareEncode(st)).favs, ['Neubau@48.2030']);
  assert.deepEqual(SM.shareDecode(SM.shareEncode({ ...st, favs: undefined })).favs, []);
});

test('R6-210: Empfänger sieht die gemerkten Viertel und kann sie übernehmen', dom, async () => {
  const sender = bootApp({ fetch: fakeOsm() });
  await search(sender, 'Sevilla');
  sender.document.querySelector('button[data-fav]').click();
  let link = '';
  Object.defineProperty(sender.navigator, 'clipboard', { value: { writeText: async u => { link = u; } } });
  sender.document.getElementById('share').click();
  await until(() => link);
  const w = bootApp({ url: link, fetch: fakeOsm() });
  const $ = id => w.document.getElementById(id);
  await until(() => $('linkFavs') && !$('linkFavs').hidden);
  assert.equal($('favCount').textContent, '0');
  $('linkFavs').querySelector('button').click();
  await until(() => $('favCount').textContent === '1');
  assert.equal($('linkFavs').hidden, true);
});

const bigGroup = () => ({ c: 'Wien', fairness: 0.6, wishes: ['whole'], people: Array.from({ length: 8 }, (_, i) => who('Person ' + i, 'party', { custom: { party: 1, chill: -0.5, food: 0.3 }, veto: ['shop'] })) });

test('R6-211: gepackter Link ist viel kürzer und liest sich gleich; alte Links gelten weiter', async () => {
  const st = bigGroup(), plain = SM.shareEncode(st), packed = await SM.shareLink(st);
  assert.match(packed, /^z\.[A-Za-z0-9_-]+$/);
  assert.ok(packed.length < plain.length / 2, `${packed.length} statt ${plain.length}`);
  assert.deepEqual(await SM.shareRead(packed), SM.shareDecode(plain));
  assert.deepEqual(await SM.shareRead(plain), SM.shareDecode(plain));
  for (const bad of ['z.', 'z.AAAA', 'z.%%%', packed.slice(0, 20)]) assert.equal(await SM.shareRead(bad), null, bad);
});

test('R6-211: die App teilt gepackt und öffnet den Link', dom, async () => {
  const web = w => { Object.assign(w, { CompressionStream, DecompressionStream, TextEncoder, TextDecoder }); };
  const sender = bootApp({ storage: { sm_people: bigGroup().people }, beforeScripts: web });
  let link = '';
  Object.defineProperty(sender.navigator, 'clipboard', { value: { writeText: async u => { link = u; } } });
  sender.document.getElementById('share').click();
  await until(() => link);
  assert.match(link, /#t=z\./);
  const w = bootApp({ url: link, beforeScripts: web });
  await until(() => w.document.querySelectorAll('#people .person').length === 8);
});

test('R6-212: überlange oder fremde Zeichen werden nicht dekodiert, Zip-Bomben nicht entpackt', async t => {
  let calls = 0;
  const real = globalThis.atob;
  t.mock.method(globalThis, 'atob', s => { calls++; return real(s); });
  assert.equal(SM.shareDecode('A'.repeat(1e6)), null);
  assert.equal(await SM.shareRead('z.' + 'A'.repeat(1e6)), null);
  assert.equal(SM.shareDecode('ab cd'), null);
  assert.equal(SM.shareDecode(123), null);
  assert.equal(calls, 0);
  const bomb = require('node:zlib').deflateRawSync(JSON.stringify({ p: [['A', 'party']], x: 'a'.repeat(1e6) })).toString('base64url');
  assert.ok(bomb.length < 16384);
  assert.equal(await SM.shareRead('z.' + bomb), null);
});

test('R6-212: ein zu großer Link verliert die Stimmen statt unlesbar zu werden', async () => {
  const votes = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['Person ' + i, Array.from({ length: 20 }, (_, j) => `Viertel ${require('node:crypto').randomBytes(24).toString('base64url')}@48.${1000 + j}`)]));
  const link = await SM.shareLink({ ...bigGroup(), votes });
  assert.ok(link.length <= 16384);
  const back = await SM.shareRead(link);
  assert.equal(back.people.length, 8);
  assert.deepEqual(back.votes, {});
});
