// Fotos-Check: fehlende Bad-/Schlafzimmer-Fotos nur melden, wenn die Fototour erkennbar nach Räumen beschriftet ist.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
const P = globalThis.StayMatchParse;

const doc = (labels, button) => {
  const state = JSON.stringify({ listing: '123', mediaItems: labels.map((l, i) => ({ baseUrl: `https://a0.muscache.com/${i}.jpg`, accessibilityLabel: l })) });
  return { querySelectorAll: q => q.startsWith('script') ? [{ textContent: state }] : button ? [{ textContent: button, getAttribute: () => null }] : [] };
};

test('Bad fehlt, Schlafzimmer vorhanden', () => {
  assert.deepEqual(P.missingRoomPhotos(doc(['Wohnzimmer Bild 1', 'Küche Bild 1', 'Schlafzimmer Bild 1', 'Schlafzimmer Bild 2']), '123'), ['bath']);
});
test('beides vorhanden ergibt eine leere Liste, beides fehlt nennt beide', () => {
  assert.deepEqual(P.missingRoomPhotos(doc(['Bedroom image 1', 'Full bathroom image 1', 'Kitchen', 'Balcony']), '123'), []);
  assert.deepEqual(P.missingRoomPhotos(doc(['Kitchen', 'Balcony', 'Living room', 'Exterior']), '123'), ['bedroom', 'bath']);
});
test('unbekannt: keine Raumbeschriftungen, zu wenige Fotos, unvollständige Liste, fremde Unterkunft', () => {
  const plain = ['Bild 1', 'Bild 2', 'Bild 3', 'Bild 4'];
  assert.equal(P.missingRoomPhotos(doc(plain), '123'), null);
  assert.equal(P.missingRoomPhotos(doc(['Kitchen', 'Balcony']), '123'), null);
  assert.equal(P.missingRoomPhotos(doc(['Kitchen', 'Balcony', 'Living room', 'Exterior'], 'Alle 30 Fotos anzeigen'), '123'), null);
  assert.equal(P.missingRoomPhotos(doc(['Kitchen', 'Balcony', 'Living room', 'Exterior']), '999'), null);
});
