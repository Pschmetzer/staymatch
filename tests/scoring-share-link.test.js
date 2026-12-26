// R5-137: Teilen-Link mit Umlauten und manipuliertem Fragment; Nächte über die Zeitumstellung
process.env.TZ = 'Europe/Berlin'; // vor dem ersten Date, sonst gäbe es in UTC keine Zeitumstellung
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const state = { c: 'Zürich', i: '2027-03-27', o: '2027-03-29', b: 300, bm: 'total', fairness: 0.6, wishes: ['whole'],
  people: [{ name: 'Jürgen Müller-Weiß', type: 'party' }, { name: 'Zoë 🎒', type: 'chill' }] };

test('Teilen-Link: Umlaute, ß und Emoji überstehen Hin- und Rückweg', () => {
  const enc = SM.shareEncode(state);
  assert.match(enc, /^[\w-]+$/, 'ohne Kodierung als Fragment nutzbar');
  const s = SM.shareDecode(enc);
  assert.equal(s.form.c, 'Zürich');
  assert.deepEqual(s.people.map(p => p.name), ['Jürgen Müller-Weiß', 'Zoë 🎒']);
});

test('Teilen-Link: abgeschnittenes oder verändertes Fragment wirft nie', () => {
  const enc = SM.shareEncode(state);
  const bad = [enc.slice(0, 1), enc.slice(0, enc.length >> 1), enc + '%%', 'A' + enc.slice(1), [...enc].reverse().join('')];
  for (let i = 0; i < enc.length; i += 7) bad.push(enc.slice(0, i) + '!' + enc.slice(i + 1));
  for (const h of bad) {
    const s = SM.shareDecode(h);
    assert.ok(s === null || (s.people.length >= 1 && s.people.length <= 30), h);
  }
});

test('Nächte: Zeitumstellung (23 und 25 Stunden) verschiebt die Zahl nicht', () => {
  assert.notEqual(new Date(2027, 2, 27).getTimezoneOffset(), new Date(2027, 2, 29).getTimezoneOffset(), 'Test braucht eine Zone mit Sommerzeit');
  assert.equal(SM.nights('2027-03-27', '2027-03-29'), 2);
  assert.equal(SM.nights('2027-10-30', '2027-11-01'), 2);
  assert.equal(SM.nights('2027-03-28T00:00:00', '2027-03-29T00:00:00'), 1, 'lokale Zeiten, 23 Stunden');
  assert.equal(SM.nights('2027-10-31T00:00:00', '2027-11-01T00:00:00'), 1, 'lokale Zeiten, 25 Stunden');
});

// IDEEN 683: Versionsfeld im Link
const raw = h => JSON.parse(Buffer.from(h, 'base64url').toString());
const pack = o => Buffer.from(JSON.stringify(o)).toString('base64url');

test('Teilen-Link: trägt ver:1; Links ohne Versionsfeld bleiben lesbar', () => {
  const o = raw(SM.shareEncode(state));
  assert.equal(o.ver, 1);
  delete o.ver;
  assert.equal(SM.shareDecode(pack(o)).form.c, 'Zürich');
});

test('Teilen-Link: eine unbekannte Fassung wird nicht geraten', () => {
  const o = raw(SM.shareEncode(state));
  for (const ver of [2, '1', null, 0]) assert.equal(SM.shareDecode(pack({ ...o, ver })), null, String(ver));
});
