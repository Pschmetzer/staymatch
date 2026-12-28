// Empfehlungen von Freunden (IDEEN 323).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, tick, hasDom, web } = require('./helpers/app-dom');
const E = require('../web/app-empfehlung.js');
const tip = { q: 'wien', c: 'Wien', a: 'Neubau', lat: 48.2, lon: 16.35, n: 'Lena', s: 5, x: 'Toll' };

test('Link prüft Sterne, Name, Lage; Neueres ersetzt', () => {
  assert.equal(E.decode('#e=' + E.encode([tip, { ...tip, s: 9 }, { ...tip, n: '' }, { ...tip, lat: 'x' }])).length, 1);
  assert.deepEqual(E.decode('#e=%'), []);
  assert.equal(E.merge([tip], [{ ...tip, s: 2 }])[0].s, 2);
  assert.equal(E.forArea([tip], 'wien', { name: 'Neubau' }, () => 9999).length, 1);
  assert.equal(E.forArea([tip], 'wien', { name: 'Anders' }, () => 100).length, 1);
  assert.equal(E.forArea([tip], 'prag', { name: 'Neubau' }, () => 0).length, 0);
});

test('in der App: Link öffnen, Empfehlung steht am Viertel, eigene speichern', { skip: !hasDom && 'jsdom fehlt', timeout: 60000 }, async () => {
  const w = bootApp(), $ = id => w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(web, 'app-empfehlung.js'), 'utf8'));
  await search(w, 'Wien');
  const a = w.SMApp.view().ranked[0], q = w.SMApp.data().q;
  w.location.hash = '#e=' + E.encode([{ ...tip, q, a: a.name, lat: a.lat, lon: a.lon, x: '<b>x</b>' }]);
  w.dispatchEvent(new w.Event('hashchange'));
  assert.match($('friendTips').textContent, /Lena empfiehlt in Wien/);
  assert.equal(w.location.hash, '');
  const art = $('area-0');
  assert.match(art.textContent, /Lena war hier/);
  assert.equal(art.querySelector('.xfriends b'), null, 'Text bleibt Text');
  art.querySelector('.xwas').click();
  const [name] = art.querySelectorAll('.xrev input');
  name.value = 'Ich';
  w.navigator.clipboard = undefined;
  art.querySelector('.xrev button').click();
  await tick(20);
  assert.equal(JSON.parse(w.localStorage.getItem('sm_reviews')).length, 1);
  assert.deepEqual(w.errors, []);
});
