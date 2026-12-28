// R7-722 bis R7-724: kleine Bonuspunkte aus OSM-Angaben, die nur neue Daten haben.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../shared/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const at = (dLat = 0) => ({ lat: 41.38 + dLat, lon: 2.17 });
const sight = fee => ({ ...at(0.001), cat: 'sights', tags: fee ? { fee } : {} });
const normOf = () => Object.fromEntries(Object.keys(C.CATEGORIES).map(k => [k, 0.5]));
const backpacker = { name: 'B', type: 'backpacker' }, chill = { name: 'C', type: 'chill' };
const scored = (pois, extras = [], checkin) => { const a = { ...at(), norm: normOf() }; SM.annotateBonus([a], pois, extras, 800, checkin); return a; };
const points = (a, p) => SM.groupScore(a.norm, [p]).scores[0];
const sum = (a, p) => SM.breakdown(a.norm, SM.weightsOf(p), points(a, p), p).reduce((n, x) => n + x.pts, 0);

test('R7-722: Sehenswürdigkeiten ohne Eintritt zählen für Backpacker extra, höchstens 5 Punkte', () => {
  const none = scored([sight('yes'), sight()]), two = scored([sight('no'), sight('no')]), many = scored(Array.from({ length: 9 }, () => sight('no')));
  assert.equal(points(two, backpacker), points(none, backpacker) + 2);
  assert.equal(points(many, backpacker), points(none, backpacker) + 5);
  assert.equal(points(many, chill), points(none, chill), 'nur Budget-Reisende');
  assert.equal(points(many, { ...backpacker, custom: { sights: 1 } }), points(none, { ...backpacker, custom: { sights: 1 } }), 'eigene Regler unverändert');
  assert.equal(sum(many, backpacker), points(many, backpacker), 'Rechenweg geht auf');
  assert.ok(SM.breakdown(many.norm, SM.weightsOf(backpacker), points(many, backpacker), backpacker).some(x => x.key === 'free' && x.pts === 5));
});

test('R7-723: Hochschule im Umkreis gibt Backpackern 3 Punkte, egal wie viele Gebäude', () => {
  const uni = { ...at(0.001), kind: 'university' }, none = scored([]), two = scored([], [uni, uni]), far = scored([], [{ ...at(0.05), kind: 'university' }]);
  assert.equal(points(two, backpacker), points(none, backpacker) + 3);
  assert.equal(points(far, backpacker), points(none, backpacker));
  assert.equal(points(two, chill), points(none, chill));
  assert.equal(sum(two, backpacker), points(two, backpacker));
  assert.match(C.overpassQuery([1, 2, 3, 4]), /\|university\)/);
});

test('R7-724: Wasserspielplätze zählen nur im Sommer und nur für Familien', () => {
  const family = { name: 'F', type: 'family' }, pad = d => ({ ...at(d), kind: 'splash_pad' });
  const spots = [pad(0.001), pad(0.0011), { ...at(0.003), kind: 'water' }, pad(0.005)];
  const none = scored([], [], '2027-07-01'), july = scored([], spots, '2027-07-01');
  assert.equal(july.bonus.water, 3, 'Geräte im Umkreis von 100 m sind ein Platz');
  assert.equal(points(july, family), points(none, family) + 4, 'höchstens 4');
  assert.equal(points(july, backpacker), points(none, backpacker));
  assert.equal(sum(july, family), points(july, family));
  for (const d of ['2027-05-31', '2027-09-01', '']) assert.equal(points(scored([], spots, d), family), points(none, family), d);
});

test('Neue Spalten sind optional und werden abgefragt', () => {
  for (const f of ['fee', 'playground']) assert.ok(C.FIELDS.includes(f) && C.OPTIONAL_FIELDS.includes(f), f);
  assert.match(C.overpassQuery([1, 2, 3, 4]), /,fee,stars,website;true;/);
});
