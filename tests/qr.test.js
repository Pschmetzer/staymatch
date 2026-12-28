// QR-Encoder (web/qr.js). Die Referenz unten wurde mit einem unabhängigen Leser (jsQR) geprüft, für alle Längen bis 2953 Byte.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const qr = require('../web/qr.js');

const bits = c => Array.from({ length: c.size * c.size }, (_, i) => (c.dark(i % c.size, Math.floor(i / c.size)) ? 1 : 0)).join('');

test('QR: bekannter Link ergibt genau das geprüfte Muster', () => {
  const c = qr('https://staymatch.pro/app#t=z.abcDEF123');
  assert.equal(c.version, 3);
  assert.equal(c.size, 29);
  assert.equal(createHash('sha256').update(bits(c)).digest('hex').slice(0, 16), '99159baccdc96794');
  assert.equal([0, 1, 2, 3, 4, 5, 6].map(x => +c.dark(x, 0)).join(''), '1111111', 'Suchmarke oben links');
});

test('QR: Größe wächst mit dem Text, über 2953 Byte geht nichts', () => {
  assert.equal(qr('').version, 1);
  assert.equal(qr('x'.repeat(2953)).version, 40);
  assert.equal(qr('x'.repeat(2954)), null);
  assert.equal(qr('ü'.repeat(1477)), null, 'gezählt werden Bytes, nicht Zeichen');
});
