// Reisekosten, Ziel-Vorschlag und Städte-Vergleich auf /vergleich (IDEEN 283–285)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../web/reisekosten.js');
const web = path.join(__dirname, '..', 'web');
let JSDOM = null; try { ({ JSDOM } = require('jsdom')); } catch {}
const dom = { skip: !JSDOM && 'jsdom nicht installiert (npm install --prefix tests)' };

test('283: jede Vorab-Stadt hat Richtwerte', () => {
  const idx = JSON.parse(fs.readFileSync(path.join(web, 'data', 'index.json'), 'utf8'));
  const ids = [...new Set(Object.values(idx).filter(v => typeof v === 'string' && v.endsWith('.json')).map(v => v.replace(/\.json$/, '')))];
  assert.deepEqual(ids.filter(i => !C.COSTS[i]), []);
});

test('283: Budget sortiert zu teure Städte nach hinten, sonst bleibt die Reihenfolge', () => {
  const ranked = [{ id: 'zurich' }, { id: 'budapest' }, { id: 'prag' }, { id: 'unbekannt' }];
  assert.deepEqual(C.byBudget(ranked, '', {}).map(x => x.r.id), ['zurich', 'budapest', 'prag', 'unbekannt']);
  const list = C.byBudget(ranked, 300, { nights: 3 });
  assert.deepEqual(list.map(x => [x.r.id, x.over]), [['budapest', false], ['prag', false], ['unbekannt', false], ['zurich', true]]);
});

const bootPage = async file => {
  const d = new JSDOM(fs.readFileSync(path.join(web, file), 'utf8'), { url: 'http://localhost/' + file.replace(/\.html$/, ''), runScripts: 'outside-only', pretendToBeVisual: true });
  const w = d.window; w.errors = []; w.addEventListener('error', e => w.errors.push(e.error || e.message));
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.fetch = async u => { const f = path.join(web, String(u).replace(/^\//, '').replace(/\?.*$/, '')); return { ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) }; };
  for (const f of ['core.js', 'i18n.js', 'scoring.js', 'gruppe.js', 'reisekosten.js', 'vergleich.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  return w;
};
const until = async (fn, ms = 60000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('Zeitüberschreitung'); await new Promise(r => setTimeout(r, 20)); } };
const type = (w, id, value) => { const e = w.document.getElementById(id); e.value = value; e.dispatchEvent(new w.Event('input', { bubbles: true })); };
const compare = async w => { w.document.getElementById('cmp').dispatchEvent(new w.Event('submit', { cancelable: true })); await until(() => !w.document.getElementById('out').hidden && !w.document.getElementById('go').disabled); };

for (const file of ['vergleich.html', 'en/compare.html']) {
  test(`283: ${file} zeigt Kosten je Stadt und ordnet nach Budget`, dom, async () => {
    const w = await bootPage(file), $ = id => w.document.getElementById(id);
    await compare(w);
    assert.match($('out').querySelector('.cost').textContent, /€/);
    assert.equal($('out').querySelectorAll('li.over').length, 0);
    type(w, 'cBudget', '400');
    await until(() => $('out').querySelector('li.over'), 5000);
    const flags = [...$('out').children].map(li => li.classList.contains('over'));
    assert.deepEqual(flags, [...flags].sort(), 'alle zu teuren Städte stehen am Ende');
    assert.match($('status').textContent, /400/);
    assert.equal(w.errors.length, 0);
  });
}

test('284: Direktvergleich nimmt nur mindestens zwei verschiedene bekannte Städte', () => {
  const list = [{ r: { id: 'prag' } }, { r: { id: 'barcelona' } }, { r: { id: 'lissabon' } }];
  assert.deepEqual(C.pick(list, ['barcelona', '', 'prag']).map(x => x.r.id), ['barcelona', 'prag']);
  assert.deepEqual(C.pick(list, ['prag', 'prag']), []);
  assert.deepEqual(C.pick(list, ['prag', 'gibtsnicht']), []);
});

test('284: Barcelona, Lissabon und Prag nebeneinander', dom, async () => {
  const w = await bootPage('vergleich.html'), $ = id => w.document.getElementById(id);
  assert.equal($('vs').hidden, true);
  await compare(w);
  ['barcelona', 'lissabon', 'prag'].forEach((id, i) => { $('cVs' + i).value = id; $('cVs' + i).dispatchEvent(new w.Event('change')); });
  const heads = [...w.document.querySelectorAll('#vs thead th')].map(e => e.textContent);
  assert.equal(heads.length, 3);
  assert.match(heads[0], /Barcelona/);
  assert.match(w.document.querySelector('#vs tbody').textContent, /Passung.*\/100/);
  type(w, 'cNights', '6'); // neue Eingabe: Tabelle bleibt und rechnet neu
  await new Promise(r => setTimeout(r, 300));
  assert.equal(w.document.querySelectorAll('#vs thead th').length, 3);
  assert.equal(w.errors.length, 0);
});

test('285: Gesamtkosten aus Unterkunft, Anreise, Essen und Ausgehen; Unsinn fällt auf die Vorgabe zurück', () => {
  assert.deepEqual(C.estimate('prag', { nights: 3, travel: 100, meals: 2, drinks: 4 }), { nights: 3, stay: 84, travel: 100, food: 60, nightlife: 30, total: 274 });
  assert.deepEqual(C.estimate('prag', { nights: -1, travel: 'x', meals: 99, bed: 50 }), { nights: 4, stay: 200, travel: 0, food: 80, nightlife: 20, total: 300 });
  assert.equal(C.estimate('toString'), null);
});

test('285: Seite zeigt die Aufschlüsselung und rechnet eigene Angaben ein', dom, async () => {
  const w = await bootPage('en/compare.html'), $ = id => w.document.getElementById(id);
  await compare(w);
  assert.match($('out').querySelector('.cost').textContent, /Lodging €\d+ \(4 nights\) \+ travel €0 \+ food €\d+ \+ going out €\d+/);
  type(w, 'cTravel', '120');
  await until(() => /travel €120/.test($('out').querySelector('.cost').textContent), 5000);
});
