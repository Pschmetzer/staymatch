// R5-13/14/15: Alle lokalen Daten löschen, Teilen-Link nur mit Initialen, gespeicherte Reise läuft ab.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
require('../web/i18n.js'); require('../web/scoring.js');
const SM = globalThis.StayMatch || (globalThis.window && globalThis.window.StayMatch);

test('R5-13: Knopf „Alle lokalen Daten löschen“ in beiden Sprachen, räumt nur sm_', () => {
  assert.match(read('web/app.html'), /id="wipeAll">Alle lokalen Daten löschen</);
  assert.match(read('web/en/app.html'), /id="wipeAll">Delete all local data</);
  const js = read('web/app.js');
  assert.match(js, /\$\('wipeAll'\)\.onclick = \(\) => \{\n  if \(!confirm/);
});

test('R5-14: Initialen im Teilen-Link, keine Klarnamen, Stimmen entfallen', () => {
  const st = { c: 'Rom', fairness: 0.6, wishes: [], people: [{ name: 'Anna Berg', type: 'party' }, { name: 'ödön von Horváth', type: 'chill' }, { name: '  ', type: 'food' }], votes: { x: 1 }, initials: true };
  const enc = SM.shareEncode(st);
  const raw = Buffer.from(enc.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.ok(!/Anna|Berg|Horv/.test(raw));
  const o = JSON.parse(raw);
  assert.equal(o.p[0][0], 'A. B.'); assert.equal(o.p[1][0], 'Ö. V. H.'); assert.match(o.p[2][0], /Person 3|^Person/);
  assert.equal(o.v, undefined);
  assert.ok(SM.shareDecode(enc));
  assert.match(read('web/app.html'), /id="shareInit"/);
});

test('R5-15: gespeicherte Reise läuft nach dem Abreisetag ab', () => {
  const now = new Date(2030, 5, 10, 12);
  assert.equal(SM.tripExpired({ checkout: '2030-06-09', savedAt: now.getTime() }, now), true);
  assert.equal(SM.tripExpired({ checkout: '2030-06-10', savedAt: now.getTime() }, now), false);
  assert.equal(SM.tripExpired({ savedAt: now.getTime() - 31 * 864e5 }, now), true);
  assert.equal(SM.tripExpired({ savedAt: now.getTime() - 5 * 864e5 }, now), false);
  assert.equal(SM.tripExpired(null, now), true);
  assert.match(read('web/app.js'), /pruneTrip\(\);\nfunction saveTrip/);
});
