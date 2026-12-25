// Backlog Runde 6, Nr. 295–304 (Viertel-Finder).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { bootApp, tick, search, hasDom } = require('./helpers/app-dom.js');
const dom = { skip: hasDom ? false : 'jsdom fehlt (npm ci --prefix tests)' };
const read = f => fs.readFileSync(`${__dirname}/../${f}`, 'utf8');

test('R6-295: „Neu beginnen“ fragt nach und behält nur die Favoriten', dom, async () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Lena', type: 'party' }], sm_fair: 0.8, sm_fav: { wien: ['A@48.2'] }, sm_groups: [], other: 1 }, url: 'http://localhost/app?c=Wien' });
  const btn = w.document.getElementById('restart');
  w.confirm = () => false; btn.click();
  assert.ok(w.localStorage.getItem('sm_people'), 'ohne Zustimmung passiert nichts');
  w.confirm = () => true; btn.click();
  assert.deepEqual(Object.keys(w.localStorage).sort(), ['other', 'sm_fav']);
  assert.equal(w.location.search, '');
});
