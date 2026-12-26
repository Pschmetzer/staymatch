// I-296 (Lärm laut Lage) und I-298 (WLAN-Tempo für Remote-Arbeit): Texte der Unterkunftsseite.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/i18n.js'); require('../extension/strings.js');
require('../extension/core.js'); require('../extension/parse.js'); require('../extension/rank.js'); require('../extension/extras.js');
const { StayMatchExtras: X } = globalThis;

test('Lärm laut Lage: Hauptstraße, über Bar, Ausgehviertel', () => {
  assert.deepEqual(X.noiseSpots('Die Wohnung liegt direkt an einer viel befahrenen Straße.'), ['road']);
  assert.deepEqual(X.noiseSpots('Das Apartment befindet sich über einer Bar.'), ['bar']);
  assert.deepEqual(X.noiseSpots('The flat is located above a pub, in the heart of the nightlife.'), ['bar', 'nightlife']);
  assert.deepEqual(X.noiseSpots('The bedroom faces a busy street.'), ['road']);
});
test('Lärm laut Lage: Verneintes und Läden in der Nähe zählen nicht', () => {
  for (const s of ['Cafés an der Hauptstraße erreicht ihr in zwei Minuten.', 'Die Wohnung liegt nicht an der Hauptstraße.',
    'Hauptstraße 5, ruhige Lage.', 'Wir informieren über die Bar nebenan.', 'The apartment is not on a main road.', 'Die Wohnung liegt nicht über einer Bar.'])
    assert.deepEqual(X.noiseSpots(s), [], s);
});
test('Lärm laut Lage: Warnung nur beim Wunsch „ruhig“', () => {
  const x = X.roomExtras({ desc: 'Das Zimmer liegt über einer Kneipe.' });
  assert.equal(X.roomNotes(x, { wishes: ['quiet'] }).warn.filter(w => /Bar oder/.test(w)).length, 1);
  assert.equal(X.roomNotes(x, {}).info.filter(w => /Bar oder/.test(w)).length, 1);
});

test('WLAN-Tempo aus dem Text: Mbit/s und Gbit, Megabyte nicht', () => {
  assert.equal(X.wifiMbps('Schnelles WLAN – 250 Mbit/s'), 250);
  assert.equal(X.wifiMbps('Wifi 87.5 Mbps'), 87);
  assert.equal(X.wifiMbps('Glasfaser mit 1 Gbit'), 1000);
  assert.equal(X.wifiMbps('Download 10 MB/s'), null);
  assert.equal(X.wifiMbps('WLAN vorhanden'), null);
});
test('WLAN-Tempo: Warnung nur für Remote-Arbeit bei langsamem Netz', () => {
  const slow = X.roomExtras({ amen: 'WLAN 8 Mbit/s' }), fast = X.roomExtras({ amen: 'WLAN 300 Mbit/s' });
  const has = list => list.some(s => /Mbit/.test(s));
  assert.ok(has(X.roomNotes(slow, { wishes: ['workspace'] }).warn));
  assert.ok(has(X.roomNotes(slow, {}).info));
  assert.ok(has(X.roomNotes(fast, { wishes: ['wifi'] }).plus));
});
