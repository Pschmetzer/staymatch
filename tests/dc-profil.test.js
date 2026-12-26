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
