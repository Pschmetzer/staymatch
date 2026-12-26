// IDEEN Nr. 405 (und das Bild aus 404): „Unsere Top 3“ als PNG von der Druckseite. jsdom hat kein Canvas: die Aufrufe werden mitgeschrieben.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

test('Panel legt Viertel und Preis pro Kopf für das Bild ab', { skip }, async () => {
  const chrome = D.chromeMock({});
  chrome.runtime.sendMessage = async () => {};
  const { doc } = D.makePage({ body: D.searchBody(), chrome });
  await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('.item.hotel'));
  [...D.shadow(doc, 'sm-search').querySelectorAll('button')].find(b => /oder als Bild/.test(b.textContent)).click();
  await D.until(() => chrome.data.printTop);
  const [first] = chrome.data.printTop.items;
  assert.match(first.perHead, /€.*pro Kopf$|pro Kopf$/);
  assert.equal(first.area, 'Gràcia');
});

function page(store, { canvas = true } = {}) {
  const w = new D.JSDOM(fs.readFileSync(path.join(D.EXT, 'print.html'), 'utf8'), { runScripts: 'outside-only', url: 'chrome-extension://abc/print.html' }).window;
  D.track(w);
  const drawn = [], saved = [];
  const ctx = { font: '', fillRect() {}, beginPath() {}, arc() {}, fill() {}, measureText: s => ({ width: String(s).length * 18 }), fillText: s => drawn.push(String(s)) };
  w.HTMLCanvasElement.prototype.getContext = () => (canvas ? ctx : null);
  w.HTMLCanvasElement.prototype.toBlob = cb => cb(new w.Blob(['x'], { type: 'image/png' }));
  w.URL.createObjectURL = () => 'blob:x';
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { saved.push(this.download); };
  w.chrome = D.chromeMock(store);
  w.eval(D.src('print.js'));
  return { w, drawn, saved, doc: w.document };
}
const printTop = { at: Date.now(), people: 4, nights: 3, items: [
  { rank: 1, title: 'Sehr lange Überschrift '.repeat(20), area: 'Gràcia', rating: 4.9, score: 87, perHead: '150 € pro Kopf', price: '600 € gesamt' },
  { rank: 2, title: 'Zwei', area: 'Born', score: 70, price: '500 € gesamt', flag: 'Eher nicht: zu wenige Betten' }] };

test('Bild speichern: Viertel, Preis pro Kopf, Punkte; lange Titel enden mit …', { skip }, async () => {
  const p = page({ printTop });
  await D.until(() => !p.doc.getElementById('imgSave').hidden);
  assert.equal(p.doc.getElementById('imgShare').hidden, true, 'ohne Teilen-Dialog kein Knopf');
  p.doc.getElementById('imgSave').click();
  await D.until(() => p.saved.length);
  assert.deepEqual(p.saved, ['staymatch-top.png']);
  for (const s of ['Unsere Top 2', '4 Personen · 3 Nächte', 'Gràcia · ★ 4,9', '150 € pro Kopf', '87', 'Punkte', '500 € gesamt', 'Eher nicht: zu wenige Betten']) assert.ok(p.drawn.includes(s), s);
  assert.ok(p.drawn.some(s => s.endsWith('…')));
  assert.ok(p.doc.getElementById('imgInfo').textContent.includes('Bild gespeichert'));
});

test('„ohne Preise“ gilt auch fürs Bild; ohne Canvas eine Meldung; ohne Daten keine Knöpfe', { skip }, async () => {
  const p = page({ printTop, settings: { share: { noPrices: true } } });
  await D.until(() => !p.doc.getElementById('imgSave').hidden);
  p.doc.getElementById('imgSave').click();
  await D.until(() => p.saved.length);
  assert.ok(!p.drawn.some(s => s.includes('€')));

  const broken = page({ printTop }, { canvas: false });
  await D.until(() => !broken.doc.getElementById('imgSave').hidden);
  broken.doc.getElementById('imgSave').click();
  await D.until(() => /nicht erstellt/.test(broken.doc.getElementById('imgInfo').textContent));
  assert.equal(broken.saved.length, 0);

  const empty = page({});
  await D.until(() => /Keine Top 3/.test(empty.doc.getElementById('meta').textContent));
  assert.equal(empty.doc.getElementById('imgSave').hidden, true);
});
