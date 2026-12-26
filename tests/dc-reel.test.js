// Kurzvideo der Top 3 (IDEEN 325): Reihenfolge und Format; die Aufnahme selbst braucht einen echten Browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../web/app-reel.js');

test('Countdown: Titel, dann Platz 3, 2, 1', () => {
  const s = R.scenes('Wien', [{ title: '1. A' }, { title: '2. B' }, { title: '3. C' }]);
  assert.deepEqual(s.map(x => x.kind === 'intro' ? 'intro' : x.place), ['intro', 3, 2, 1]);
});

test('MP4 wenn möglich, sonst WebM, sonst nichts', () => {
  assert.equal(R.mimeType(() => true), 'video/mp4;codecs=avc1');
  assert.equal(R.mimeType(x => x.startsWith('video/webm')), 'video/webm;codecs=vp9');
  assert.equal(R.mimeType(() => false), '');
});
