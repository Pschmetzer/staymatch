// Viertel-Quartett (IDEEN 804): web/quartett.js und quartett.html
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Q = require('../web/quartett.js');
const D = require('./helpers/dom.js');
const WEB = path.join(__dirname, '..', 'web');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);
const read = f => fs.readFileSync(path.join(WEB, f), 'utf8');
const zurich = JSON.parse(read('data/zurich.json'));

test('804: Karten aus den Vorab-Daten, Werte 0–100, Namen eindeutig', () => {
  const cards = Q.cardsOf(zurich, 'zurich');
  assert.ok(cards.length > 5);
  assert.equal(new Set(cards.map(c => c.name)).size, cards.length);
  for (const c of cards) for (const [k] of Q.STATS) assert.ok(Number.isInteger(c.v[k]) && c.v[k] >= 0 && c.v[k] <= 100, `${c.name} ${k} ${c.v[k]}`);
});

test('804: Link überträgt nur Stadt und Name, Unsinn fällt weg', () => {
  const refs = [['zurich', 'Niederdorf & Co'], ['zurich', 'Niederdorf & Co'], ['../etc', 'x'], ['wien', 7]];
  assert.deepEqual(Q.parseHash(Q.toHash(refs)), [['zurich', 'Niederdorf & Co']]);
  for (const h of ['', '#k=', '#k=%E0%A4%A', '#k={"a":1}', '#other']) assert.deepEqual(Q.parseHash(h), [], h);
  assert.equal(Q.parseHash(Q.toHash(Array.from({ length: 99 }, (_, i) => ['wien', 'V' + i]))).length, 40);
});

test('804: Stadt wählen, sammeln, Sammlung bleibt; Link zeigt fremde Karten', { skip }, async () => {
  const name = Q.cardsOf(zurich, 'zurich')[0].name;
  const w = new D.JSDOM(read('quartett.html'), { runScripts: 'outside-only', url: 'https://staymatch.pro/quartett' + Q.toHash([['zurich', name], ['zurich', 'gibt es nicht']]) }).window;
  D.track(w);
  w.fetch = async u => ({ ok: true, json: async () => JSON.parse(read(u.slice(1).replace(/\?.*$/, ''))) });
  for (const f of ['core.js', 'i18n.js', 'scoring.js', 'quartett.js']) w.eval(read(f));
  const d = w.document;
  await D.until(() => d.querySelector('#sharedList li'));
  assert.equal(d.querySelectorAll('#sharedList li').length, 1);
  assert.equal(d.getElementById('count').textContent, '0', 'ein Link ändert die Sammlung nicht von selbst');
  d.getElementById('city').value = 'zurich';
  d.getElementById('city').onchange();
  await D.until(() => d.querySelector('#deckList li'));
  d.querySelector('#deckList [data-collect]').click();
  await D.until(() => d.querySelector('#mineList li'));
  assert.equal(d.getElementById('count').textContent, '1');
  assert.equal(JSON.parse(w.localStorage.getItem('sm_quartett')).length, 1);
  assert.match(d.querySelector('#mineList').textContent, /Zürich/);
});
