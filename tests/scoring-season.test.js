// Nebensaison: Strände und Strandbars zählen weniger
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const at = (m, cat, name, tags = {}) => ({ lat: 41 + m / 111320, lon: 2, cat, name, tags });

test('Nebensaison: Nord November bis März, Süd Mai bis September, Tropen nie', () => {
  assert.equal(SM.offSeason(11, 41), true);
  assert.equal(SM.offSeason(7, 41), false);
  assert.equal(SM.offSeason(7, -34), true);
  assert.equal(SM.offSeason(11, -34), false);
  assert.equal(SM.offSeason(1, 7), false);
  assert.equal(SM.offSeason(0, 41), false); // kein Datum
});

test('markSeason: Strand, Bar am Strand und Strandbar dem Namen nach; im Sommer wieder ganz', () => {
  const pois = [at(0, 'chill', '', { natural: 'beach' }), at(50, 'party', 'Bar Sol'), at(900, 'party', 'Chiringuito Pepe'), at(900, 'party', 'Bar Centro'), at(10, 'chill', 'Parc', { leisure: 'park' })];
  assert.deepEqual(SM.markSeason(pois, true).map(p => p.f), [0.3, 0.3, 0.3, undefined, undefined]);
  assert.ok(SM.markSeason(pois, false).every(p => !('f' in p)));
});

test('scoreAreas: im November weniger Punkte für das Strandviertel, Anzahlen gleich', () => {
  const areas = () => [{ name: 'Strand', lat: 41, lon: 2 }, { name: 'Stadt', lat: 41.05, lon: 2 }];
  const pois = [...Array.from({ length: 8 }, (_, i) => at(20 + i, 'party', `Chiringuito ${i}`)), ...Array.from({ length: 8 }, (_, i) => ({ ...at(0, 'party', `Bar ${i}`), lat: 41.05 }))];
  const summer = SM.scoreAreas(areas(), SM.markSeason(pois, false), 800);
  const winter = SM.scoreAreas(areas(), SM.markSeason(pois, true), 800);
  assert.ok(winter[0].norm.party < summer[0].norm.party);
  assert.ok(winter[0].norm.party < winter[1].norm.party);
  assert.equal(winter[0].counts.party, summer[0].counts.party);
});
