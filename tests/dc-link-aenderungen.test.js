// Änderungen gegenüber der vorigen Version eines Gruppen-Links markieren (IDEEN 834).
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
const state = (p = people, extra = {}) => ({ c: 'Barcelona', i: '2099-12-07', o: '2099-12-11', b: 800, bm: 'total', cur: 'EUR', fairness: 0.6, people: p, wishes: [], ...extra });
async function open(s, storage = {}) {
  const w = bootApp({ url: 'http://localhost/app#t=' + SM.shareEncode(s), storage,
    beforeScripts: win => { win.fetch = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' }); } });
  w.eval(fs.readFileSync(path.join(web, 'app-trips.js'), 'utf8'));
  await tick(40);
  return w;
}
const kept = w => ({ sm_seen_links: JSON.parse(w.localStorage.getItem('sm_seen_links')) });
const lines = w => [...w.document.querySelectorAll('#linkChanges li mark')].map(x => x.textContent);

test('beim ersten Link nichts, beim nächsten die Änderungen je Person und bei den Angaben', dom, async () => {
  const first = await open(state());
  await until(() => first.localStorage.getItem('sm_seen_links'));
  assert.equal(first.document.getElementById('linkChanges'), null);
  const next = state([people[0], { name: 'Tom', type: 'party' }, { name: 'Ben', type: 'chill' }], { o: '2099-12-12' });
  const w = await open(next, kept(first));
  await until(() => w.document.getElementById('linkChanges'));
  assert.ok(lines(w).includes('Tom: Chill → Party'));
  assert.ok(lines(w).some(x => x.startsWith('Neu dabei: Ben')));
  assert.ok(lines(w).includes('Nicht mehr dabei: Mia'));
  assert.ok(lines(w).includes('Zeitraum: 07.–11.12. → 07.–12.12.'));
  // derselbe Link nach dem Neuladen: dieselbe Markierung; ausblendbar
  const again = await open(next, kept(w));
  await until(() => again.document.getElementById('linkChanges'));
  assert.ok(lines(again).includes('Tom: Chill → Party'));
  again.document.querySelector('#linkChanges button').click();
  assert.equal(again.document.getElementById('linkChanges'), null);
  assert.deepEqual(w.errors, []);
});

test('gleicher Stand oder eine andere Gruppe: keine Markierung', dom, async () => {
  const first = await open(state());
  await until(() => first.localStorage.getItem('sm_seen_links'));
  for (const s of [state(people, { fairness: 0.2 }), state([{ name: 'Ada', type: 'party' }, { name: 'Bo', type: 'chill' }])]) {
    const w = await open(s, kept(first));
    assert.equal(w.document.getElementById('linkChanges'), null);
  }
});
