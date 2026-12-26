// Suche in einem Satz (IDEEN 316): Erkennung und Übernahme ins Formular.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web } = require('./helpers/app-dom');
const { parse } = require('../web/app-satz.js');
const now = new Date(2026, 11, 26);

test('Beispielsatz: Stadt und Monat (erster Freitag im nächsten Juni)', () => {
  assert.deepEqual(parse('Finde uns was in Lissabon für Juni', now), { city: 'Lissabon', checkin: '2027-06-04', checkout: '2027-06-08' });
});

test('Personen, Nächte, Budget, Stimmung, mehrteilige Namen', () => {
  const r = parse('Wir sind 4 und wollen feiern, ein Wochenende nach Santiago de Compostela im Mai, 200 € pro Person', now);
  assert.deepEqual([r.city, r.people, r.nights, r.budget, r.budgetMode, r.vibe], ['Santiago de Compostela', 4, 2, 200, 'pp', 'party']);
  assert.deepEqual([r.checkin, r.checkout], ['2027-05-07', '2027-05-09']);
  assert.equal(parse('zu zweit nach Frankfurt am Main', now).city, 'Frankfurt am Main');
  assert.equal(parse('zu zweit nach Frankfurt am Main', now).people, 2);
  assert.equal(parse('Find us something in Prague for June', now).city, 'Prague');
});

test('Monat ohne Stadt, laufender Monat, Unverständliches', () => {
  assert.equal(parse('in Juni', now).city, undefined);
  assert.equal(parse('im Dezember', new Date(2026, 11, 1)).checkin, '2026-12-04');
  assert.deepEqual(parse('hallo du', now), {});
});

test('Satz füllt Formular, Gruppe und startet die Suche; rückgängig stellt alles her', { skip: !hasDom && 'jsdom fehlt' }, () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Lena', type: 'sights' }] } }), $ = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(web, 'app-satz.js'), 'utf8'));
  let runs = 0; w.SMApp.run = () => { runs++; };
  $('satzText').value = 'Zu dritt ruhig in Wien, 900 Euro';
  $('satzGo').click();
  assert.equal($('city').value, 'Wien');
  assert.equal($('budget').value, '900');
  assert.equal(w.SMApp.people().length, 3);
  assert.equal(w.SMApp.people()[0].name, 'Lena');
  assert.equal(runs, 1);
  $('undoBtn').click();
  assert.equal(w.SMApp.people().length, 1);
  assert.deepEqual(w.errors, []);
});
