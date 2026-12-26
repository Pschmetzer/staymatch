// Gruppen-Funktionen aus gruppe-plus.js und ballot.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, search, hasDom, web } = require('./helpers/app-dom.js');
const B = require('../web/ballot.js');

// App samt Gruppen-Skripten starten und Wien suchen
async function app(opts = {}) {
  const w = bootApp(opts);
  for (const f of ['gruppe.js', 'ballot.js', 'gruppe-plus.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  return w;
}
const two = { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Jonas', type: 'chill' }], sm_me: JSON.stringify('Lena') };

test('Stimmen: nur gültige Werte, Rangplatz nur einmal, höchstens 10 Punkte', () => {
  assert.deepEqual(B.cleanVote('thumbs', { a: 1, b: -1, c: 2, d: '1' }), { a: 1, b: -1 });
  assert.deepEqual(B.cleanVote('rank', { a: 1, b: 1, c: 3, d: 4 }), { a: 1, c: 3 });
  assert.deepEqual(B.cleanVote('points', { a: 8, b: 5, c: 1 }), { a: 8, b: 2 });
  assert.deepEqual(B.setValue('rank', { a: 1, b: 2 }, 'b', 1), { b: 1 });
  assert.deepEqual(B.setValue('points', { a: 7 }, 'b', 9), { a: 7, b: 3 });
  assert.deepEqual(B.setValue('thumbs', { a: 1 }, 'a', 0), {});
});

test('Stimmen: Auswertung, Zusammenführen, Link', () => {
  const v = { Lena: { x: 1, y: 2 }, Jonas: { y: 1 } };
  assert.deepEqual(B.tally('rank', v).map(e => [e.key, e.score]), [['y', 5], ['x', 3]]);
  assert.deepEqual(B.merge({ Lena: { x: 1 }, Alt: { x: 1 } }, { Lena: { y: 1 }, Jonas: { y: 1 } }, 'Lena'),
    { Lena: { x: 1 }, Alt: { x: 1 }, Jonas: { y: 1 } });
  assert.deepEqual(B.decode(B.encode({ m: 'points', v })), { m: 'points', v });
  for (const bad of ['', 'x!', 'aGFsbG8', 'a'.repeat(20000), null]) assert.equal(B.decode(bad), null);
  assert.equal(Object.keys(B.cleanVoters('thumbs', JSON.parse('{"__proto__":{"a":1}}'))).length, 1);
});

test('App: Daumen abgeben, Stand und Speicher', { skip: !hasDom }, async () => {
  const w = await app({ storage: two });
  await search(w, 'Wien');
  const box = w.document.getElementById('areaVote');
  assert.equal(box.hidden, false);
  box.querySelector('button[data-v="1"]').click();
  assert.match(box.querySelector('#voteResult').textContent, /: 1 \(Lena\)/);
  const saved = JSON.parse(w.localStorage.getItem('sm_ballot'));
  assert.equal(Object.values(saved)[0].m, 'thumbs');
  assert.deepEqual(w.errors, []);
});

test('App: Stimmen aus einem Abstimmlink werden übernommen', { skip: !hasDom }, async () => {
  const w = await app({ storage: two });
  await search(w, 'Wien');
  const key = w.SMApp.areaKey(w.SMApp.view().ranked[0]);
  w.location.hash = '#w=' + B.encode({ m: 'points', c: 'Wien', v: { Jonas: { [key]: 6 } } });
  await until(() => w.document.querySelector('#voteResult'));
  assert.match(w.document.querySelector('#voteResult').textContent, /: 6 \(Jonas\)/);
});

// ---- Abstimmung über Unterkünfte (wahl.js) ----
const W = require('../web/wahl.js');

test('Unterkünfte: nur Airbnb-Links, Name davor, keine doppelten', () => {
  const r = W.parseListings('Loft https://www.airbnb.de/rooms/123?x=1\nhttps://www.airbnb.com/rooms/123\nhttps://evil.example/rooms/9\nhttps://www.airbnb.com/rooms/456');
  assert.deepEqual(r.items, [['www.airbnb.de', '123', 'Loft'], ['www.airbnb.com', '456', '']]);
  assert.equal(r.bad, 1);
});

test('Unterkünfte: Link wird geprüft, eigene Stimme und eigener Kommentar bleiben beim Zusammenführen', () => {
  const base = { id: 'abcd1234', l: [['www.airbnb.de', '1', 'A']], v: {}, c: {} };
  assert.equal(W.clean({ ...base, l: [['evil.example', '1', '']] }), null);
  const dirty = W.clean({ ...base, v: { Mia: { 1: 5, 2: 1 } }, c: { Mia: { 1: 'x'.repeat(500) } } });
  assert.deepEqual(dirty.v, {});
  assert.equal(dirty.c.Mia['1'].length, W.MAX_COMMENT);
  const local = W.clean({ ...base, v: { Ich: { 1: 1 } }, c: { Ich: { 1: 'gut' } } });
  const inc = W.clean({ ...base, l: [...base.l, ['www.airbnb.de', '2', 'B']], v: { Ich: { 1: -1 }, Mia: { 2: 1 } } });
  const m = W.merge(local, inc, 'Ich');
  assert.deepEqual(m.v, { Ich: { 1: 1 }, Mia: { 2: 1 } });
  assert.equal(m.c.Ich['1'], 'gut');
  assert.equal(m.l.length, 2);
});

test('Seite /wahl: starten, abstimmen, kommentieren, Link enthält alles', { skip: !hasDom }, () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(fs.readFileSync(path.join(web, 'wahl.html'), 'utf8'), { url: 'https://staymatch.pro/wahl', runScripts: 'outside-only' });
  const w = dom.window, $ = id => w.document.getElementById(id);
  Object.defineProperty(w.navigator, 'language', { value: 'de-DE' });
  for (const f of ['ballot.js', 'wahl.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  $('links').value = 'Loft https://www.airbnb.de/rooms/123';
  $('start').click();
  assert.equal($('box').hidden, false);
  $('name').value = 'Mia';
  $('name').dispatchEvent(new w.Event('change'));
  $('items').querySelector('button[data-v="1"]').click();
  const input = $('items').querySelector('input');
  input.value = 'Toller Balkon';
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.match($('standings').textContent, /Loft: 👍 1 · 👎 0/);
  const state = W.clean(B.decode(w.location.hash.slice(3), W.MAX_LINK));
  assert.deepEqual(state.v, { Mia: { 123: 1 } });
  assert.equal(state.c.Mia['123'], 'Toller Balkon');
  assert.match($('items').querySelector('ul').textContent, /👍 Mia: Toller Balkon/);
});

// ---- Quiz ----
const P = require('../web/gruppe-plus.js');
const SMs = require('../web/scoring.js') && globalThis.StayMatch;

test('Quiz: erst mit allen Antworten ein Ergebnis, jede Antwort nennt bekannte Typen', () => {
  assert.equal(P.quizResult([0, 0, 0, 0]), null);
  assert.deepEqual(P.quizResult([0, 1, 1, 1, 1]), { type: 'foodie', type2: 'party' });
  assert.deepEqual(P.quizResult([0, 3, 3, 3, 0]), { type: 'party' }); // zweiter Typ nur, wenn er mindestens halb so stark ist
  for (const q of P.QUIZ) for (const [, pts] of q.a) for (const k of Object.keys(pts)) assert.ok(SMs.PRESETS[k], k);
});

test('App: Quiz setzt den Typ der gewählten Person', { skip: !hasDom }, async () => {
  const w = await app({ storage: two });
  const d = w.document;
  [3, 3, 3, 0, 3].forEach((a, i) => { d.querySelector(`input[name="quiz${i}"][value="${a}"]`).checked = true; });
  d.getElementById('quizWho').value = '1';
  d.getElementById('quizGo').click();
  assert.equal(w.SMApp.people()[1].type, P.quizResult([3, 3, 3, 0, 3]).type);
  assert.equal(w.SMApp.people()[0].type, 'party');
});

// ---- Gruppen-Profil ----
test('Gruppen-Profil: Anteile ergeben 100, Mischtyp zählt halb, viele Typen werden zusammengefasst', () => {
  assert.deepEqual(P.groupProfile([{ type: 'party' }, { type: 'chill' }, { type: 'party', type2: 'culture' }, { type: 'chill' }, { type: 'culture' }]),
    [{ key: 'chill', pct: 40 }, { key: 'party', pct: 30 }, { key: 'culture', pct: 30 }]);
  assert.deepEqual(P.groupProfile([{ type: 'party', type2: 'sights', mix: 40 }]), [{ key: 'party', pct: 60 }, { key: 'sights', pct: 40 }]);
  assert.equal(P.groupProfile([{ type: 'party' }, { type: 'chill' }, { type: 'sights' }]).reduce((n, e) => n + e.pct, 0), 100);
  const many = P.groupProfile(['party', 'chill', 'sights', 'foodie', 'sport', 'culture', 'nature', 'daily'].map(type => ({ type })));
  assert.equal(many.length, 6);
  assert.equal(many[5].key, 'other');
  assert.equal(many.reduce((n, e) => n + e.pct, 0), 100);
});

test('App: Gruppen-Profil erscheint ab zwei Personen', { skip: !hasDom }, async () => {
  const w = await app({ storage: two });
  await search(w, 'Wien');
  const box = w.document.getElementById('groupProfile');
  assert.equal(box.hidden, false);
  assert.match(box.textContent, /Eure Gruppe ist 50 % .*50 % /);
  assert.equal(box.querySelectorAll('.profilebar span').length, 2);
});

// ---- Split-Stay ----
const area = (name, lon, scores) => ({ name, lat: 48.2, lon, group: { scores, total: Math.round(0.6 * Math.min(...scores) + 0.4 * (scores[0] + scores[1]) / 2) } });
const pair = [{ name: 'Lena' }, { name: 'Jonas' }];

test('Split-Stay: nur ohne guten Kompromiss, nah beieinander und mit Gewinn', () => {
  const party = area('P', 16.37, [95, 20]), calm = area('R', 16.38, [20, 95]), mid = area('M', 16.375, [50, 50]);
  const r = P.splitStay([party, calm, mid], pair, 0.6);
  assert.deepEqual([r.a.name, r.b.name].sort(), ['P', 'R']);
  assert.deepEqual(r.names.flat().sort(), ['Jonas', 'Lena']);
  assert.equal(r.total, 95);
  assert.ok(r.m >= 300 && r.m <= 1500);
  assert.equal(P.splitStay([party, calm, area('Gut', 16.375, [80, 80])], pair, 0.6), null);
  assert.equal(P.splitStay([party, area('Weit', 16.47, [20, 95])], pair, 0.6), null);
  assert.equal(P.splitStay([party, calm], [pair[0]], 0.6), null);
});

// ---- Hälfte-Hälfte ----
const nArea = (name, party, chill, scores) => ({ name, lat: 48.2, lon: 16.37, norm: { party, chill }, group: { scores, total: Math.min(...scores) } });

test('Hälfte-Hälfte: bei Gegensätzen je ein Viertel und halbe Nächte, sonst nichts', () => {
  const ppl = [{ name: 'Lena', type: 'party' }, { name: 'Jonas', type: 'chill' }];
  const areas = [nArea('Laut', 1, 0, [90, 10]), nArea('Ruhig', 0, 1, [10, 90]), nArea('Mitte', 0.5, 0.5, [50, 50])];
  const r = P.halfAndHalf(areas, ppl, 0.6, '2027-01-30', 5);
  assert.deepEqual(r.map(x => [x.area.name, x.names, x.nights, x.checkin, x.checkout]),
    [['Laut', ['Lena'], 3, '2027-01-30', '2027-02-02'], ['Ruhig', ['Jonas'], 2, '2027-02-02', '2027-02-04']]);
  assert.equal(P.halfAndHalf(areas, ppl, 0.6, '2027-01-30', 1), null);
  assert.equal(P.halfAndHalf(areas, ppl, 0.6, '', 4), null);
  assert.equal(P.halfAndHalf(areas, [ppl[0], { name: 'Mia', type: 'party' }], 0.6, '2027-01-30', 4), null);
});

test('App: Teilgruppen- und Teilzeitraum-Links', { skip: !hasDom }, async () => {
  const w = await app({ storage: two });
  await search(w, 'Wien');
  const a = w.SMApp.view().ranked[0];
  const sub = new URL(w.SMApp.airbnbUrl(a, { adults: 1 }));
  assert.equal(sub.searchParams.get('adults'), '1');
  const part = new URL(w.SMApp.airbnbUrl(a, { checkin: '2027-03-01', checkout: '2027-03-03' }));
  assert.equal(part.searchParams.get('checkin'), '2027-03-01');
  assert.equal(part.searchParams.get('adults'), '2');
  const box = w.document.getElementById('halfStay');
  if (!box.hidden) assert.equal(box.querySelectorAll('a').length, 2);
  assert.deepEqual(w.errors, []);
});

// ---- Trusted Types ----
test('Neues Markup geht unverändert durch die Policy (auch Punkte und Rangliste)', { skip: !hasDom }, async () => {
  const { html } = require('../web/tt.js');
  const w = await app({ storage: two });
  await search(w, 'Wien');
  const d = w.document, box = d.getElementById('areaVote');
  for (const m of ['rank', 'points', 'thumbs']) {
    const sel = box.querySelector('#voteMethod'); sel.value = m; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
    for (const id of ['areaVote', 'groupProfile', 'quiz', 'splitStay', 'halfStay']) {
      // Neu einlesen wie der Browser: so steht das Markup in derselben Schreibweise da wie beim Einsetzen
      const markup = d.getElementById(id).innerHTML.replace(/ style="[^"]*"/g, '').replace(/(<\/?)summary/g, '$1summary');
      assert.equal(html(markup), markup, `${id} (${m})`);
    }
  }
});
