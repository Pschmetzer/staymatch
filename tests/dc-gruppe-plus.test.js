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
