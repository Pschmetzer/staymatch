// Gruppen-Link: Begrüßung, Gast-Modus, „Das bin ich“, Zurückschicken (IDEEN 829–832) und Taste N (IDEEN 828).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, tick, hasDom, web } = require('./helpers/app-dom');
const dom = { skip: !hasDom && 'jsdom fehlt' };
require('../web/core.js');
require('../web/i18n.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

const people = [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }, { name: 'Mia', type: 'sights' }];
const state = (p = people, extra = {}) => ({ c: '', i: '2099-12-07', o: '2099-12-11', b: 800, bm: 'total', cur: 'EUR', fairness: 0.6, people: p, wishes: [], ...extra });
const hashOf = s => '#t=' + SM.shareEncode(s);
const run = (w, f) => w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
const boot = (opts = {}, ...files) => { const w = bootApp(opts); for (const f of files.length ? files : ['app-trips.js']) run(w, f); return w; };
const invite = async (s = state({ ...people } && people, { c: 'Barcelona' }), opts = {}) => {
  const w = boot({ url: 'http://localhost/app' + hashOf(s), ...opts, beforeScripts: win => { win.fetch = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' }); } });
  await until(() => w.document.getElementById('guest'));
  return w;
};
const change = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };

test('Begrüßung mit Name, Stadt, Zeitraum, Anzahl; Formular zu; „Alle Einstellungen“ öffnet es', dom, async () => {
  const w = await invite(), $ = id => w.document.getElementById(id);
  assert.equal($('guestHi').textContent, 'Lena hat dich eingeladen: Barcelona, 07.–11.12., 3 Personen.');
  assert.equal($('f').hidden, true);
  assert.equal($('guestType').disabled, true);
  [...$('guest').querySelectorAll('button')].at(-1).click();
  assert.equal($('guest'), null);
  assert.equal($('f').hidden, false);
  assert.deepEqual(w.errors, []);
});

test('„Das bin ich“ ändert nur die eigene Zeile; der Rücklink trägt den neuen Stand', dom, async () => {
  const w = await invite(), $ = id => w.document.getElementById(id);
  let copied = '';
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async v => { copied = v; } }, configurable: true });
  change(w, $('guestMe'), '1');
  assert.equal($('guestType').value, 'chill');
  change(w, $('guestType'), 'party');
  assert.deepEqual(Array.from(w.SMApp.people(), p => [p.name, p.type]), [['Lena', 'party'], ['Tom', 'party'], ['Mia', 'sights']]);
  const back = $('guest').querySelector('button.primary');
  await until(() => !back.disabled);
  back.click();
  await tick(5);
  assert.match(copied, /^Ich hab mich eingetragen: Tom ist Party\b.*http:\/\/localhost\/app#t=/s);
  const s = await SM.shareRead(copied.split('#t=')[1]);
  assert.deepEqual(s.people.map(p => [p.name, p.type]), [['Lena', 'party'], ['Tom', 'party'], ['Mia', 'sights']]);
  assert.equal(s.form.c, 'Barcelona');
  // der eigene Rücklink begrüßt nicht noch einmal
  assert.ok(JSON.parse(w.localStorage.getItem('sm_own_links')).includes(copied.split('#t=')[1]));
  assert.deepEqual(w.errors, []);
});

test('wer noch nicht in der Liste steht, fügt sich hinzu', dom, async () => {
  const w = await invite(), $ = id => w.document.getElementById(id);
  change(w, $('guestMe'), 'new');
  $('guestName').value = '  Ben ';
  $('guestName').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.deepEqual(Array.from(w.SMApp.people(), p => p.name), ['Lena', 'Tom', 'Mia', 'Ben']);
  assert.equal($('guestMe').value, '3');
  assert.equal($('guestType').disabled, false);
});

test('keine Begrüßung: eigener Link, nur eine Person, kein Link', dom, async () => {
  const s = state(), token = hashOf(s).slice(3);
  for (const opts of [{ url: 'http://localhost/app' + hashOf(s), storage: { sm_own_links: [token] } }, { url: 'http://localhost/app' + hashOf(state([people[0]])) }, {}]) {
    const w = boot(opts);
    await tick(30);
    assert.equal(w.document.getElementById('guest'), null);
  }
});

test('Taste N fügt eine Person hinzu und setzt den Fokus in ihr Namensfeld; im Textfeld passiert nichts', dom, () => {
  const w = boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }] } }, 'insights.js', 'app-more.js'), d = w.document;
  const press = (el, key) => el.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  press(d.getElementById('city'), 'n');
  assert.equal(w.SMApp.people().length, 1);
  press(d.body, 'n');
  assert.equal(w.SMApp.people().length, 2);
  assert.equal(d.activeElement.value, 'Person 2');
});

test('eigene Einladung kommt zurück: keine Begrüßung', dom, async () => {
  const w = boot({ url: 'http://localhost/app' + hashOf(state(people, { c: 'Barcelona' })), storage: { sm_own_hosts: ['Lena|barcelona'] } });
  await tick(30);
  assert.equal(w.document.getElementById('guest'), null);
});

test('zwei Stände zusammenführen: Widersprüche wählen, Neue kommen dazu, meine bleiben', dom, async () => {
  const w = boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }, { name: 'Tom', type: 'chill' }, { name: 'Ben', type: 'sport' }] } }), $ = id => w.document.getElementById(id);
  w.SMApp.run = () => {};
  $('city').value = 'Wien'; $('budget').value = '900';
  const theirs = state([{ name: 'lena', type: 'party' }, { name: 'Tom', type: 'party', veto: ['clubs'] }, { name: 'Mia', type: 'sights' }], { c: 'Prag', b: 700, i: '', o: '' });
  $('mergeText').value = 'Hier der neue Stand: http://localhost/app' + hashOf(theirs);
  $('mergeCheck').click();
  await until(() => $('mergeOut').querySelector('button'));
  const sets = [...$('mergeOut').querySelectorAll('fieldset')];
  assert.deepEqual(sets.map(f => f.querySelector('legend').textContent), ['Tom', 'Stadt', 'Budget']);
  assert.match($('mergeMsg').textContent, /3 Widersprüche/);
  assert.match($('mergeOut').textContent, /Neu dazu: Mia/);
  assert.match($('mergeOut').textContent, /bleibt: Ben/);
  const radios = sets[0].querySelectorAll('input'); // Tom: Stand aus dem Link nehmen; Stadt und Budget bleiben meine
  radios[1].checked = true; radios[1].dispatchEvent(new w.Event('change'));
  $('mergeOut').querySelector('button.primary').click();
  assert.deepEqual(Array.from(w.SMApp.people(), p => [p.name, p.type]), [['Lena', 'party'], ['Tom', 'party'], ['Ben', 'sport'], ['Mia', 'sights']]);
  assert.deepEqual(Array.from(w.SMApp.people()[1].veto), ['clubs']);
  assert.equal($('city').value, 'Wien');
  assert.equal($('budget').value, '900');
  assert.equal($('undo').hidden, false);
  assert.deepEqual(w.errors, []);
});

test('zusammenführen: leer, ohne Link, kaputt, gleich', dom, async () => {
  const w = boot({ storage: { sm_people: [{ name: 'Lena', type: 'party' }] } }), $ = id => w.document.getElementById(id);
  const tryIt = async v => { $('mergeText').value = v; $('mergeCheck').click(); await tick(20); return $('mergeMsg').textContent; };
  assert.match(await tryIt(''), /Füg zuerst/);
  assert.match(await tryIt('hallo'), /kein StayMatch-Link/);
  assert.match(await tryIt('#t=kaputt'), /beschädigt/);
  const f = w.SMApp.formState();
  assert.match(await tryIt(hashOf(state([{ name: 'Lena', type: 'party' }], { c: f.c, i: f.i, o: f.o, b: 0 }))), /gleich/);
});
