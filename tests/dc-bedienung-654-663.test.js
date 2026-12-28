'use strict';
// Viertel-Finder, Bedienung (IDEEN 654–663)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, tick, hasDom, web } = require('./helpers/app-dom.js');
const opt = { skip: !hasDom && 'jsdom fehlt' };
const get = w => id => w.document.getElementById(id);
const dump = w => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)]));

test('654: nach dem Neuladen steht das letzte Ergebnis wieder da, ohne neue Abfrage', opt, async () => {
  const a = bootApp();
  await search(a, 'Barcelona');
  const first = get(a)('results').querySelector('h3, h2, b').textContent;
  const b = bootApp({ storage: dump(a) });
  await until(() => get(b)('results').children.length > 0);
  assert.equal(get(b)('results').querySelector('h3, h2, b').textContent, first);
  assert.ok(b.requests.every(u => /^\/?data\//.test(u) || u.startsWith('http://localhost/data/')), b.requests.join(' '));
});

test('654: ohne frühere Suche oder mit anderer Stadt im Feld passiert nichts', opt, async () => {
  for (const storage of [{ sm_form: { c: 'Barcelona' } }, { sm_form: { c: 'Rom' }, sm_last: { city: 'barcelona', key: null } }, { sm_form: { c: 'Nirgendwo' }, sm_last: { city: 'nirgendwo', key: 'sm_osm4_weg', geo: { name: 'x' } } }]) {
    const w = bootApp({ storage });
    await tick(60);
    assert.equal(get(w)('results').children.length, 0);
    assert.deepEqual(w.requests.filter(u => /^https?:/.test(u)), []);
  }
});

test('654: live geladene Stadt kommt aus dem Tageszwischenspeicher, ohne Nominatim und Overpass', opt, async () => {
  require('../web/core.js'); require('../web/i18n.js'); require('../web/scoring.js');
  const C = globalThis.StayMatchCore, d = globalThis.StayMatch.fromFile(JSON.parse(fs.readFileSync(path.join(web, 'data', 'salzburg.json'), 'utf8')));
  const key = 'sm_osm4_test', cache = { t: Date.now() - 3600e3, fields: C.FIELDS, rows: d.rows.map(r => C.FIELDS.map(f => r[f] || '')) };
  const w = bootApp({ storage: { sm_form: { c: 'Testdorf' }, sm_last: { city: 'testdorf', key, geo: d.geo }, [key]: cache } });
  await until(() => get(w)('results').children.length > 0);
  assert.deepEqual(w.requests.filter(u => /^https?:/.test(u)), []);
  assert.equal(w.document.activeElement, w.document.body, 'kein Fokus-Sprung beim Wiederherstellen');
});

test('655: Typ per Emoji-Knopf wählen, auch mit den Pfeiltasten; der Fokus bleibt', opt, async () => {
  const w = bootApp(), doc = w.document;
  const group = () => doc.querySelector('#people .types');
  const checked = () => group().querySelector('[aria-checked="true"]');
  assert.equal(group().querySelectorAll('[role="radio"]').length, Object.keys(w.StayMatch.PRESETS).length + 3); // dazu „Ruhig“, „Mir egal“ und „Günstig“
  assert.ok([...group().children].every(b => b.getAttribute('aria-label')));
  group().querySelector('[data-type="party"]').click();
  assert.equal(checked().dataset.type, 'party');
  assert.equal(w.SMApp.people()[0].type, 'party');
  assert.match(doc.querySelector('#people .tinfo').textContent, /Party: Bars, Clubs/);
  checked().focus();
  checked().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  assert.equal(w.SMApp.people()[0].type, 'chill');
  assert.equal(doc.activeElement, checked());
  group().querySelector('[data-type="quiet"]').click();
  assert.equal(checked().dataset.type, 'quiet');
});

test('657: doppelte Namen werden nummeriert (Tippen, Einfügen aus Text, Hinzufügen)', opt, async () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }] } });
  const names = () => [...w.document.querySelectorAll('#people .person input')].map(x => x.value);
  const second = w.document.querySelectorAll('#people .person input')[1];
  second.focus(); second.value = 'lena'; second.dispatchEvent(new w.Event('input', { bubbles: true })); second.blur();
  assert.deepEqual(names(), ['Lena', 'lena 2']);
  assert.equal(w.SMApp.people()[1].name, 'lena 2');
  get(w)('paste').value = 'Lena party, Mia sights, Mia chill';
  get(w)('pasteAdd').click();
  assert.deepEqual(names(), ['Lena', 'lena 2', 'Lena 3', 'Mia', 'Mia 2']);
  get(w)('paste').value = 'Ada, Ada'; get(w)('pasteGo').click();
  assert.deepEqual(names(), ['Ada', 'Ada 2']);
  assert.equal(w.SMUniqueName('Person 2', [{ name: 'Person 2' }]), 'Person 3');
});

const bootExtra = o => { const w = bootApp(o); w.eval(fs.readFileSync(path.join(web, 'app-extra.js'), 'utf8')); return w; };

test('660: Schnellwahl Wochenende, 3, 5, 7 Nächte', opt, async () => {
  const w = bootExtra(), $ = get(w), btn = n => $('quickRange').querySelector(`[data-n="${n}"]`);
  const nights = () => w.StayMatch.nights($('checkin').value, $('checkout').value);
  assert.equal($('quickRange').querySelectorAll('button').length, 4);
  const from = $('checkin').value;
  for (const n of [3, 5, 7]) {
    btn(n).click();
    assert.deepEqual([$('checkin').value, nights(), btn(n).getAttribute('aria-pressed')], [from, n, 'true']);
  }
  btn(0).click();
  assert.deepEqual([new Date($('checkin').value + 'T12:00:00').getDay(), nights()], [5, 2]);
  assert.ok($('checkin').value >= from);
  assert.equal(btn(0).getAttribute('aria-pressed'), 'true');
  assert.equal(btn(7).getAttribute('aria-pressed'), 'false');
  await tick(350);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_form')).o, $('checkout').value, 'gemerkt wie von Hand');
});

test('662: zuletzt gesuchte Städte als Chips, neueste zuerst, ohne Doppelte, höchstens fünf', opt, async () => {
  const w = bootExtra({ storage: { sm_recent: ['Rom', 'Wien', 'barcelona', 'Paris', 'Prag'] } }), $ = get(w);
  const chips = () => [...$('recentCities').querySelectorAll('button')].map(b => b.textContent);
  assert.deepEqual(chips(), ['Rom', 'Wien', 'barcelona', 'Paris', 'Prag']);
  await search(w, 'Barcelona');
  assert.deepEqual(chips(), ['Barcelona', 'Rom', 'Wien', 'Paris', 'Prag']);
  $('recentCities').querySelector('[data-city="Rom"]').click();
  await until(() => chips()[0] === 'Rom');
  assert.equal($('city').value, 'Rom');
  assert.equal(chips().length, 5);
  assert.equal(get(bootExtra())('recentCities').hidden, true, 'ohne Suche keine leere Zeile');
});

test('663: Budget mit Tausendertrennzeichen und Währungszeichen, gerechnet wird mit der Zahl', opt, async () => {
  const w = bootApp({ storage: { sm_form: { b: 12500 } } }), $ = get(w), field = $('budget');
  assert.equal(field.value, '12.500');
  assert.equal($('budgetCur').textContent, '€');
  field.focus(); assert.equal(field.value, '12500');
  field.value = '1600'; field.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(field.value, '1600', 'beim Tippen wird nichts umgeschrieben');
  field.blur(); assert.equal(field.value, '1.600');
  assert.equal($('budgetRange').value, '1600');
  assert.equal(w.SMApp.formState().b, 1600);
  for (const [text, n] of [['1.200', 1200], ['1,200', 1200], ['1 200', 1200], ['800,50', 801], ['-5', 0], ['abc', 0]]) { field.value = text; assert.equal(w.budgetVal(), n, text); }
  field.value = '2.000';
  $('budgetMode').value = 'night'; $('budgetMode').dispatchEvent(new w.Event('change'));
  assert.equal(w.budgetVal(), Math.round(2000 / w.StayMatch.nights($('checkin').value, $('checkout').value)));
  $('currency').value = 'CHF'; $('currency').dispatchEvent(new w.Event('change'));
  assert.equal($('budgetCur').textContent, 'CHF');
});
