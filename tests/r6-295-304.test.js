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

test('R6-296: Chips schalten egal → wichtig → sehr wichtig → stört, Regler nur unter „Experte“', dom, () => {
  const w = bootApp({ storage: { sm_people: [{ name: 'Du', type: 'chill' }] } });
  const $ = id => w.document.getElementById(id);
  $('people').querySelector('.tunebtn').click();
  const chip = $('people').querySelector('[data-w="sport"]'), range = $('people').querySelector('[data-k="sport"]');
  assert.equal(range.closest('details').open, false);
  const seen = [chip.textContent];
  for (let i = 0; i < 4; i++) { chip.click(); seen.push(chip.textContent); }
  assert.deepEqual(seen.map(x => x.split(': ')[1]), ['egal', 'wichtig', 'sehr wichtig', 'stört', 'egal']);
  chip.click(); // wichtig
  assert.equal(range.value, '5');
  assert.equal(JSON.parse(w.localStorage.getItem('sm_people'))[0].custom.sport, 0.5);
  range.value = '-3'; range.dispatchEvent(new w.Event('input'));
  assert.match(chip.textContent, /stört/);
  $('people').querySelector('[data-veto="party"]').click();
  assert.deepEqual(JSON.parse(w.localStorage.getItem('sm_people'))[0].veto, ['party']);
});
