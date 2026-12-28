// Geheime Wünsche (IDEEN 790): der Ablauf auf der Seite, von der Städtewahl über die verdeckten Eingaben bis zum Gruppenergebnis.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch {}
const web = path.join(__dirname, '..', 'web');
const until = async fn => { for (let i = 0; i < 400; i++) { const x = fn(); if (x) return x; await new Promise(r => setTimeout(r, 25)); } throw new Error('Zeitüberschreitung beim Warten'); };

test('zwei Personen geben verdeckt ein, gezeigt wird nur das Gruppenergebnis', { skip: !JSDOM && 'jsdom fehlt' }, async () => {
  const dom = new JSDOM(fs.readFileSync(path.join(web, 'geheim.html'), 'utf8'), { url: 'http://localhost/geheim' });
  const asked = [];
  Object.assign(globalThis, {
    window: globalThis, document: dom.window.document, location: dom.window.location,
    fetch: async u => { asked.push(u); return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(path.join(web, u.slice(1)), 'utf8')) }; },
  });
  require('../web/core.js');
  require('../web/i18n.js');
  require('../web/geheim.js');
  const $ = id => document.getElementById(id);
  const press = async text => (await until(() => [...document.querySelectorAll('#stage button')].find(b => b.textContent === text))).click();

  await until(() => $('city'));
  $('city').value = 'wien';
  $('count').value = '2';
  await press('Los');
  for (const [n, type] of [[1, 'chill'], [2, 'foodie']]) {
    assert.match(document.querySelector('#stage h2').textContent, new RegExp(`Person ${n} von 2`));
    await press('Ich bin dran');
    await press('Verdeckt speichern'); // ohne Wahl passiert nichts
    assert.match($('status').textContent, /Wähle zuerst/);
    $('type').value = type;
    $('veto').value = 'clubs';
    await press('Verdeckt speichern');
    assert.equal($('type'), null, 'die Eingaben sind aus der Seite verschwunden');
  }
  await press('Ergebnis zeigen');
  await until(() => document.querySelector('#stage ol li'));
  assert.match(document.querySelector('#stage ol li').textContent, /^.+: \d+ von 100$/);
  assert.deepEqual(asked, ['/twins.json', '/data/wien.json']);
  await press('Neu starten');
  assert.ok($('city'));
});
