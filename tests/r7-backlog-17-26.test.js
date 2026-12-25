const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
const P = globalThis.StayMatchParse;

test('R7-17: Gesamt- und Nachtwörter wie auf der Suchseite (fi, hu, tr, el)', () => {
  for (const s of ['€750 yhteensä', '€750 összesen', '750 € toplam', 'Σύνολο 750 €', '750 € συνολικά']) assert.equal(P.bookPrice(s).total, 750, s);
  assert.equal(P.bookPrice('75 € gecelik').night, 75);
});

test('R7-23: Poolbillard ist kein Pool', () => {
  for (const s of ['Billard pool', 'Billiard-Pool', 'Pool billiards', 'Pool-Billard', 'Pool table']) assert.equal(P.amenities(s).pool, false, s);
  for (const s of ['Pool', 'Private pool', 'Billard, Pool', 'Billiards\nPool']) assert.equal(P.amenities(s).pool, true, s);
});

test('R7-24: Superhost nur vom Abzeichen oder „ist Superhost“', () => {
  for (const s of ['Superhost', 'Anna\n★ Superhost\nGastgeber seit 2016', 'Anna · Superhost', 'Superhost. Gastgeber seit 2016.', 'Anna ist Superhost.', 'Anna is a Superhost.', 'Ana es Superanfitriona', 'Luc est Superhôte'])
    assert.equal(P.hostInfo(s).superhost, true, s);
  for (const s of ['Was ist ein Superhost?', 'Superhost werden', 'Superhosts sind erfahrene Gastgeber.', 'Erfahre mehr über Superhosts', 'Anna ist kein Superhost.'])
    assert.equal(P.hostInfo(s).superhost, false, s);
});
