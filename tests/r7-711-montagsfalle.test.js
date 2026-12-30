'use strict';
const test = require('node:test');
const assert = require('node:assert');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch, C = globalThis.StayMatchCore;

test('R7-711: opening_hours montags lesen, im Zweifel nichts behaupten', () => {
  const closed = ['Tu-Su 10:00-18:00', 'Mo off; Tu-Su 10:00-18:00', 'Mo-Su 10:00-18:00; Mo off', 'Tu-Fr 10:00-17:00, Sa,Su 11:00-18:00', 'Tu-Su,PH 10:00-18:00', 'We-Su 12:00-20:00; PH off', 'Mo,Tu closed; We-Su 10:00-18:00'];
  const open = ['24/7', '10:00-18:00', 'Mo-Su 10:00-18:00', 'Sa-Mo 10:00-16:00', 'Mo-Fr 09:00-12:00,14:00-18:00', 'Tu-Su 10:00-18:00; Mo 12:00-16:00', 'Mo-Su 10:00-18:00; PH off'];
  const unknown = ['', 'Apr-Sep: Tu-Su 10:00-18:00', 'by appointment', 'Mo[1] off', 'Tu-Su sunrise-sunset', 'PH off', 'Su off'];
  for (const h of closed) assert.equal(SM.closedMondays(h), true, h);
  for (const h of open) assert.equal(SM.closedMondays(h), false, h);
  for (const h of unknown) assert.equal(SM.closedMondays(h), null, h);
});

test('R7-711: nur Reisen mit Montag, nur Sehenswürdigkeiten mit Zeiten', () => {
  assert.equal(SM.tripHasMonday('2027-01-01', '2027-01-04'), true); // Fr–Mo
  assert.equal(SM.tripHasMonday('2027-01-05', '2027-01-10'), false); // Di–So
  assert.equal(SM.tripHasMonday('2027-01-04', '2027-01-04'), true);
  assert.equal(SM.tripHasMonday('', ''), false);
  const a = { lat: 50, lon: 8 };
  const poi = (tourism, opening_hours, lat = 50) => ({ lat, lon: 8, tags: { tourism, opening_hours } });
  const pois = [poi('museum', 'Tu-Su 10:00-18:00'), poi('gallery', 'Mo-Su 10:00-18:00'), poi('museum', 'by appointment'), poi('viewpoint', 'Mo off'), poi('museum', 'Mo off', 51), poi('museum', '')];
  assert.deepEqual(SM.mondayClosures(a, pois, 800), { closed: 1, known: 2 });
  assert.ok(C.FIELDS.includes('opening_hours') && C.OPTIONAL_FIELDS.includes('opening_hours'));
});

test('R7-711: „||“ in den Öffnungszeiten wirft den Ort nicht aus den Daten', () => {
  const v = C.FIELDS.map((f, i) => (i === 3 ? 'Museum' : f === 'opening_hours' ? 'Tu-Su 10:00-18:00 || "Termin"' : ''));
  const r = C.parseOverpassCsv('kopf\n' + v.join('\t'));
  assert.equal(r.dropped, 0);
  assert.equal(r.rows[0][C.FIELDS.indexOf('opening_hours')], 'Tu-Su 10:00-18:00 || "Termin"');
});
