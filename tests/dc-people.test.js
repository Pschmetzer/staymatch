// Mitreisende: Avatar wählen (IDEEN 106).
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, hasDom } = require('./helpers/app-dom');
const dom = { skip: !hasDom && 'jsdom fehlt' };

const three = [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }, { name: 'Mia', type: 'sights' }];
const boot = (people = three) => bootApp({ storage: { sm_people: people } });
const stored = w => JSON.parse(w.localStorage.getItem('sm_people'));
const change = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('Avatar wird gewählt, gespeichert, in der Plakette gezeigt und reist im Teilen-Link mit', dom, () => {
  const w = boot(), S = w.StayMatch;
  change(w, w.document.querySelectorAll('#people .avatar')[1], '🦊');
  assert.equal(stored(w)[1].av, '🦊');
  assert.equal(w.document.querySelectorAll('#people .avatar')[1].value, '🦊');
  assert.match(S.personBadge(stored(w)[1], 1), />🦊</);
  const back = S.shareDecode(S.shareEncode({ people: stored(w), fairness: 0.6, wishes: [] }));
  assert.deepEqual(Array.from(back.people, p => p.av), [undefined, '🦊', undefined]);
  change(w, w.document.querySelectorAll('#people .avatar')[1], '');
  assert.equal(stored(w)[1].av, undefined);
});

test('Nur Zeichen aus der Liste; allein reisend gibt es keine Bedienzeile', dom, () => {
  const w = boot([{ name: 'Du', type: 'sights', av: '<b>' }]);
  assert.equal(w.StayMatch.cleanPerson({ name: 'x', av: '<img>' }).av, undefined);
  assert.equal(w.document.querySelector('#people .pline'), null);
});
