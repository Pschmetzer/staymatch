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
