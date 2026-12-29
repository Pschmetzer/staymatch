'use strict';
// R6-213 bis R6-222: Teilen-Link, Rückgängig, Gruppe, Formular-Vorbelegung und Fokus im Viertel-Finder
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, tick, hasDom } = require('./helpers/app-dom.js');
require('../web/i18n.js'); require('../web/scoring.js');
const SM = globalThis.StayMatch || globalThis.window.StayMatch;

const skip = !hasDom && 'jsdom fehlt';
const boot = async opt => {
  const w = bootApp(opt);
  w.eval(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'web', 'app-extra.js'), 'utf8'));
  await tick(20);
  return { w, $: id => w.document.getElementById(id), fire: (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true })) };
};
const link = () => 'http://localhost/app#t=' + SM.shareEncode({ c: '', people: [{ name: 'A', type: 'chill' }], fairness: 0.6, wishes: [] });

test('R6-213: ein ungültiger Teilen-Link bietet kein Rückgängig an', { skip }, async () => {
  const { $ } = await boot({ url: 'http://localhost/app#t=abc' });
  assert.equal($('undo').hidden, true);
  assert.match($('errMsg').textContent, /beschädigt/);
});

test('R6-214: jede eigene Änderung nimmt den #t=-Link aus der Adresszeile', { skip }, async () => {
  const acts = {
    'Umkreis-Knopf': ({ w, $ }) => [...$('radiusSeg').querySelectorAll('button')].find(b => b.dataset.v !== $('radius').value).click(),
    'Fairness-Regler': ({ $, fire }) => { $('fair').value = 80; fire($('fair'), 'input'); },
    'Budget': ({ $, fire }) => { $('budget').value = 500; fire($('budget'), 'input'); },
    'Wunsch-Haken': ({ w }) => w.document.querySelector('#wishes input').click(),
    'Wünsche per Modul': ({ w }) => w.SMApp.setWishes(['wifi']),
    'Fairness per Modul': ({ w }) => w.SMApp.setFair(0.8),
    'Schnellwahl Stadt': ({ $ }) => $('cityChips').querySelector('button').click(),
  };
  for (const [name, act] of Object.entries(acts)) {
    const app = await boot({ url: link() });
    assert.match(app.w.location.hash, /^#t=/, name);
    act(app);
    assert.equal(app.w.location.hash, '', name);
  }
});

test('R6-215: Personen aus Text lassen sich hinzufügen, „Du“ bleibt', { skip }, async () => {
  const { w, $ } = await boot();
  const names = () => Array.from(w.SMApp.people(), p => p.name); // Array aus dem Test-Realm, sonst scheitert deepEqual
  $('paste').value = 'Lena Party, Tom Chill'; $('pasteAdd').click();
  assert.deepEqual(names(), ['Du', 'Lena', 'Tom']);
  $('undoBtn').click();
  assert.deepEqual(names(), ['Du']);
  $('paste').value = 'Mia Chill'; $('pasteGo').click();
  assert.deepEqual(names(), ['Mia']);
});

test('R6-216: 20 Auswahlen bleiben, die 21. meldet, welche wegfällt', { skip }, async () => {
  const sm_groups = Array.from({ length: 19 }, (_, i) => ({ name: 'G' + i, people: [{ name: 'A', type: 'chill' }] }));
  const { w, $ } = await boot({ storage: { sm_groups } });
  const save = name => { $('tplName').value = name; $('tplSave').click(); };
  save('zwanzig');
  assert.doesNotMatch($('tplMsg').textContent, /entfernt/);
  save('einundzwanzig');
  assert.match($('tplMsg').textContent, /„G0“ wurde dafür entfernt \(höchstens 20\)/);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_groups')).length, 20);
});

test('R6-217: mehrere Schritte zurück, per Knopf und Strg+Z, höchstens fünf', { skip }, async () => {
  const { w, $ } = await boot();
  const count = () => w.SMApp.people().length;
  const ctrlZ = (target = w.document.body) => target.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
  const add = i => { $('paste').value = 'P' + i; $('pasteAdd').click(); };
  add(1); add(2);
  $('undoBtn').click();
  assert.equal(count(), 2);
  assert.equal($('undo').hidden, false, 'der Schritt davor bleibt angeboten');
  ctrlZ($('paste'));
  assert.equal(count(), 2, 'im Textfeld gehört Strg+Z dem Browser');
  ctrlZ();
  assert.equal(count(), 1);
  assert.equal($('undo').hidden, true);
  for (let i = 0; i < 7; i++) add(i);
  for (let i = 0; i < 7; i++) ctrlZ();
  assert.equal(count(), 3, 'nur fünf Schritte');
});

test('R6-218: „Wohin?“ ist leer, zeigt die zuletzt gesuchte Stadt und markiert sie beim Fokus', { skip }, async () => {
  assert.equal((await boot()).$('city').value, '');
  const { $ } = await boot({ storage: { sm_form: { c: 'Lissabon' } } });
  assert.equal($('city').value, 'Lissabon');
  $('city').focus();
  assert.equal($('city').selectionStart + '-' + $('city').selectionEnd, '0-8');
});

test('R6-219: ohne Eingabe kein Budget und kein Preisfilter', { skip }, async () => {
  const { $ } = await boot();
  assert.equal($('budget').value, '');
  assert.doesNotMatch($('budgetInfo').textContent, /€ pro|Budget 0/);
  assert.equal((await boot({ storage: { sm_form: { b: 0 } } })).$('budget').value, '');
  assert.equal((await boot({ storage: { sm_form: { b: 600 } } })).$('budget').value, '600');
  assert.doesNotMatch(SM.airbnbUrl({ lat: 41.4, lon: 2.16, name: 'G', city: 'B', checkin: '2030-01-07', checkout: '2030-01-11', adults: 2, priceMaxNight: 0 }), /price_max/);
});

test('R6-220: Kinder zählen bei den Mindest-Schlafzimmern mit, Babys nicht', { skip }, async () => {
  const { $ } = await boot({ storage: { sm_people: [{ name: 'A', type: 'chill' }, { name: 'B', type: 'chill' }], sm_form: { k: 3, y: 1 } } });
  assert.match($('bedsLabel').textContent, /Mindestens 3 Schlafzimmer/);
});

test('R6-221: #peopleLabel ist kein label ohne Ziel, sondern benennt die Personenliste', { skip }, async () => {
  const { $ } = await boot();
  assert.notEqual($('peopleLabel').tagName, 'LABEL');
  assert.equal($('people').getAttribute('role'), 'group');
  assert.equal($('people').getAttribute('aria-labelledby'), 'peopleLabel');
});

test('R6-222: Typwechsel und ⚙️ behalten den Fokus', { skip }, async () => {
  const { w, $, fire } = await boot({ storage: { sm_people: [{ name: 'A', type: 'chill' }, { name: 'B', type: 'chill' }] } });
  const row = () => $('people').querySelectorAll('.person')[1];
  const at = () => w.document.activeElement;
  const gear = () => row().querySelector('.tunebtn');
  gear().focus(); gear().click();
  assert.ok(at() === gear() && gear().getAttribute('aria-expanded') === 'true');
  const type = k => row().parentElement.querySelector(`.types [data-type="${k}"]`); // Emoji-Knöpfe statt Auswahlliste (IDEEN 655)
  type('party').focus(); type('party').click();
  assert.ok(at() === type('party'));
  const mix = () => w.document.getElementById('mix-1');
  mix().focus(); mix().value = 'food'; fire(mix(), 'change');
  assert.ok(at() === mix());
  gear().focus(); gear().click();
  assert.ok(at() === gear() && gear().getAttribute('aria-expanded') === 'false');
});
