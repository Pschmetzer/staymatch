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

const names = w => [...w.document.querySelectorAll('#people .person input')].map(x => x.value);
const grip = (w, i) => w.document.querySelectorAll('#people .grip')[i];

test('Pfeiltasten verschieben eine Person, Fokus und Speicherstand folgen', dom, () => {
  const w = boot();
  const key = (i, k) => grip(w, i).dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  key(0, 'ArrowDown');
  assert.deepEqual(names(w), ['Tom', 'Lena', 'Mia']);
  assert.deepEqual(stored(w).map(p => p.name), ['Tom', 'Lena', 'Mia']);
  assert.equal(w.document.activeElement, grip(w, 1));
  assert.match(w.document.getElementById('saidPeople').textContent, /Lena .* 2/);
  key(0, 'ArrowUp'); // oben geht es nicht weiter
  assert.deepEqual(names(w), ['Tom', 'Lena', 'Mia']);
});

test('Ziehen mit dem Zeiger legt die Person an der Zielstelle ab', dom, () => {
  const w = boot();
  w.document.querySelectorAll('#people .pbox').forEach((b, i) => { b.getBoundingClientRect = () => ({ top: i * 100, bottom: i * 100 + 90 }); });
  const at = (type, y) => grip(w, 2).dispatchEvent(new w.MouseEvent(type, { clientY: y, button: 0, bubbles: true }));
  at('pointerdown', 250); at('pointermove', 10);
  assert.ok(w.document.querySelectorAll('#people .pbox')[0].classList.contains('dropat'));
  at('pointerup', 10);
  assert.deepEqual(names(w), ['Mia', 'Lena', 'Tom']);
  assert.equal(w.document.querySelector('.dropat, .dragging'), null);
});
