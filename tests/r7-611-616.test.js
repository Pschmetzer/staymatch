const test = require('node:test');
const assert = require('node:assert');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const { StayMatchExtras: X } = globalThis;

test('R7-611: Höchstzahl an Tieren gegen die Reise', () => {
  const x = X.roomExtras({ rules: 'Max. 1 Haustier.' });
  assert.equal(x.petMax, 1);
  const over = X.roomNotes(x, { pets: 2 });
  assert.ok(over.warn.some(w => w === 'Haustiere: höchstens 1 Tier (ihr reist mit 2 Tieren)'), String(over.warn));
  const fits = X.roomNotes(x, { pets: 1 });
  assert.equal(fits.warn.length, 0);
  assert.ok(fits.info.some(w => w === 'Haustiere: höchstens 1 Tier'));
  assert.ok(X.roomNotes(X.roomExtras({ rules: 'Keine Katzen, max. 2 Tiere.' }), { pets: 1 }).warn.some(w => /keine Katzen/.test(w)));
});

test('R7-613: „Gastgeber hat Hund“ zählt, „keinen Hund“ nicht', () => {
  assert.deepEqual(X.allergy('Der Gastgeber hat einen Hund.'), ['Hund lebt in der Unterkunft']);
  assert.deepEqual(X.allergy('The host has two cats.'), ['Katze lebt in der Unterkunft']);
  assert.deepEqual(X.allergy('Gastgeberin hat Hund'), ['Hund lebt in der Unterkunft']);
  for (const s of ['Der Gastgeber hat keinen Hund.', 'We have a dog bed for your pet.', 'Wir haben ein Hundebett.', 'Host has no cats.']) assert.deepEqual(X.allergy(s), [], s);
});

test('R7-614: eingezäunt nur ohne Verneinung, Hunde-Hinweis ohne Zaun', () => {
  for (const s of ['Eingezäunter Garten', 'Fully fenced garden']) assert.equal(X.features(s).fencedGarden, true, s);
  for (const s of ['Der Garten ist nicht eingezäunt.', 'The garden is not fully fenced.', "The yard isn't fenced.", 'Unfenced garden']) assert.equal(X.features(s).fencedGarden, undefined, s);
  const n = X.roomNotes(X.roomExtras({ desc: 'Garten, nicht eingezäunt.' }), { pets: 1 });
  assert.ok(n.info.some(w => /Zaun nicht angegeben/.test(w)));
  assert.ok(!n.plus.some(w => /Eingezäunt/.test(w)));
});

test('R7-615: Rauchen erlaubt warnt, Verbote und „nur draußen“ nicht', () => {
  const warns = (rules, ctx = {}) => X.roomNotes(X.roomExtras({ rules }), ctx).warn.some(w => /Rauchen erlaubt/.test(w));
  assert.equal(warns('Rauchen ist erlaubt.'), true);
  assert.equal(warns('Smoking is allowed'), true);
  assert.equal(warns('Rauchen ist erlaubt.', { smoker: true }), false);
  assert.equal(warns('Smoking is allowed on the balcony'), false);
  for (const s of ['No smoking allowed', 'Kein Rauchen erlaubt', 'Non-fumeurs autorisés uniquement', 'No se permite fumar']) assert.equal(X.roomExtras({ rules: s }).smokingOk, false, s);
});
