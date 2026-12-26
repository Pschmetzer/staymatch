'use strict';
// R7-591 bis R7-600
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../extension/i18n.js'); require('../extension/strings.js'); require('../extension/core.js');
require('../extension/parse.js'); require('../extension/rank.js'); require('../extension/hints.js'); require('../extension/extras.js');
const R = globalThis.StayMatchRank, H = globalThis.StayMatchHints, X = globalThis.StayMatchExtras;

test('R7-593: Souterrain zählt als dunkel, nur mit Wohnbezug', () => {
  const found = t => H.reviewHintData(t).some(h => JSON.stringify(h).includes('dunkel'));
  assert.ok(found('Die Wohnung liegt im Souterrain.'));
  assert.ok(found('It is a basement apartment.'));
  assert.ok(!found('Die Waschmaschine steht im Souterrain.'));
  const x = X.roomExtras({ desc: 'Gemütliche Souterrainwohnung' });
  assert.equal(x.basement, true);
  assert.ok(X.roomNotes(x, { wishes: ['workspace'] }).warn.some(w => w.startsWith('Souterrain')));
  assert.ok(X.roomNotes(x, {}).info.some(w => w.startsWith('Souterrain')));
});

test('R7-596: Rechnung ist ein wählbares Plus nur bei gewerblichem Gastgeber', () => {
  const w = X.EXTRA_WISHES.invoice;
  assert.equal(w.check(null, { pro: true }), true);
  assert.equal(w.check(null, { pro: false }), null);
  assert.deepEqual(R.wishScore({ id: '1', pro: true }, ['invoice'], {}).hit, [w.ok]);
  assert.equal(R.wishScore({ id: '1' }, ['invoice'], {}).value, null);
  assert.ok(X.wishesFromSentence('Dienstreise, ich brauche eine Rechnung').wishes.includes('invoice'));
});

test('R7-597: eigener Geschmack je Wunsch-Profil', () => {
  const items = [
    { vote: 1, locality: 'Mitte', tasteProfile: 'work' },
    { vote: 1, locality: 'Strand', tasteProfile: 'holiday' },
    { vote: 1, locality: 'Altstadt' },
  ];
  assert.deepEqual(R.buildTaste(items, 'work').localities, ['Mitte', 'Altstadt']);
  assert.deepEqual(R.buildTaste(items, 'holiday').localities, ['Strand', 'Altstadt']);
  assert.equal(R.buildTaste(items).likedCount, 3);
});

test('R7-598: Stecker je Reiseland, Stadt nur ohne Land, unbekannt bleibt stumm', () => {
  assert.deepEqual(X.plugInfo('GB'), { type: 'G', volt: 230, adapter: 'yes' });
  assert.equal(X.plugInfo(null, 'Rom').adapter, 'flat');
  assert.equal(X.plugInfo('Germany', 'London'), null);
  assert.equal(X.plugInfo(null, 'Berlin'), null);
  const x = X.roomExtras({});
  assert.ok(X.roomNotes(x, { country: 'United Kingdom' }).info.includes('Steckdosen Typ G, 230 V: Adapter nötig (für Stecker aus Deutschland)'));
  assert.ok(X.roomNotes(x, { city: 'Tokio' }).info.some(i => i.includes('100 V')));
});

test('R7-599: Bibliotheken werden abgefragt und gesammelt, aber nicht gewertet', () => {
  const C = require('../shared/core.js');
  const SM = C.splitRows ? C : globalThis.StayMatchCore;
  const { extras, raw } = SM.splitRows([{ lat: 52.5, lon: 13.4, amenity: 'library', name: 'Stadtbibliothek' }], () => []);
  assert.deepEqual(extras.map(x => x.kind), ['library']);
  assert.deepEqual(raw, []);
  assert.ok(SM.EXTRA_TAGS.some(([k, v]) => k === 'amenity' && v === 'library'));
});
