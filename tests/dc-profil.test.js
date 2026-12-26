// Abzeichen (IDEEN 320).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, hasDom, web } = require('./helpers/app-dom');
const P = require('../web/app-profil.js');

test('Verlauf: eine Reise je Stadt und Tag, Kaputtes fällt weg', () => {
  const e = (q, d) => ({ q, d, w: {} });
  const h = P.record(P.record([null, 'x', e('wien', '1')], e('wien', '1')), e('prag', '1'));
  assert.deepEqual(h.map(x => x.q), ['wien', 'prag']);
  assert.equal(P.record(Array.from({ length: 60 }, (_, i) => e('c' + i, '1')), e('z', '1')).length, 50);
});

test('Zähler und Abzeichen', () => {
  const c = P.counts({ history: [{ q: 'a', d: '1', w: {} }, { q: 'a', d: '2', w: {} }], fav: { a: ['x', 'y'] }, game: { t: { Ich: 0 } }, ballot: { me: 'Ich', 'h/1': { Ich: 1 }, 'h/2': { Du: 1 } }, reviews: [{}], me: 'Ich' });
  assert.deepEqual(c, { cities: 1, votes: 4, reviews: 1 });
  assert.deepEqual(P.badges(c).filter(b => b.won).map(b => b.id), ['city1', 'vote1', 'review1']);
  assert.deepEqual(P.counts({ history: null, fav: 'x', ballot: [1] }), { cities: 0, votes: 0, reviews: 0 });
});

test('in der App: eine Suche bringt das erste Abzeichen', { skip: !hasDom && 'jsdom fehlt', timeout: 60000 }, async () => {
  const w = bootApp(), $ = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(web, 'app-profil.js'), 'utf8'));
  assert.equal($('profil').hidden, true);
  await search(w, 'Wien');
  assert.equal($('profil').hidden, false);
  assert.match($('profil').textContent, /Erste Reise/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_history')).length, 1);
  assert.deepEqual(w.errors, []);
});

test('Reise-DNA: erst ab drei Reisen, Schnitt und Abneigungen', () => {
  const e = (q, w) => ({ q, d: '1', w });
  assert.equal(P.dna([e('a', { party: 1 })]), null);
  const d = P.dna([e('a', { party: -1, chill: 1 }), e('b', { party: -0.5, chill: 1, food: 0.5 }), e('c', { party: 0, chill: 1, food: 1 })]);
  assert.equal(d.trips, 3);
  assert.deepEqual(d.top, [{ k: 'chill', pct: 67 }, { k: 'food', pct: 33 }]);
  assert.deepEqual(d.dislikes, ['party']);
});

test('in der App: DNA als Wünsche übernehmen', { skip: !hasDom && 'jsdom fehlt' }, () => {
  const e = q => ({ q, d: '1', w: { party: 1, chill: 0 } });
  const w = bootApp({ storage: { sm_history: [e('a'), e('b'), e('c')] } }), $ = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(web, 'app-profil.js'), 'utf8'));
  $('dnaUse').click();
  assert.equal(w.SMApp.people()[0].custom.party, 1);
  $('dnaReset').click();
  assert.equal($('dna').hidden, true);
  assert.deepEqual(w.errors, []);
});
