// R6-176: Export → Import ergibt dieselben Einträge (mit und ohne Persönliches); Abbrechen bleibt still.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);
vm.runInThisContext(D.src('i18n.js')); vm.runInThisContext(D.src('strings.js')); vm.runInThisContext(D.src('import.js'));
const I = globalThis.StayMatchImport;

const LISTINGS = {
  'l:101': { id: '101', schema: I.SCHEMA, title: 'Loft „Ático“ – 1’234 €', url: 'https://www.airbnb.de/rooms/101', image: 'https://a0.muscache.com/a.jpg', rating: 4.92, reviewCount: 210, pricePerNight: 120.5, currency: '€', locality: 'Gràcia', lat: 41.4, lon: 2.16, vote: 1, visits: 3, firstSeen: 100, lastSeen: 2000,
    note: 'Balkon\n"Süden"; ruhig', tags: ['Plan A'], hostId: '99', checkin: '2026-05-01', checkout: '2026-05-05', booked: { at: 5, checkin: '2026-05-01' }, priceHistory: [{ t: 1, p: 118 }], hints: ['ruhig'] },
  'l:102': { id: '102', schema: I.SCHEMA, title: 'Zimmer', url: 'https://www.airbnb.de/rooms/102', visits: 1, lastSeen: 1000, vote: -1 },
};

function extensionPage(html, scripts, data) {
  const chrome = D.chromeMock(data);
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, html), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: `chrome-extension://x/${html}` });
  const w = dom.window; w.chrome = chrome; D.track(w);
  const alerts = []; let blob = null;
  w.alert = m => alerts.push(m);
  w.URL.createObjectURL = b => { blob = b; return 'blob:x'; };
  w.HTMLAnchorElement.prototype.click = () => {};
  for (const f of scripts) w.eval(D.src(f));
  return { w, chrome, doc: w.document, alerts, blob: () => blob };
}
const popup = data => extensionPage('popup.html', ['core.js', 'rank.js', 'extras.js', 'import.js', 'popup.js'], data);
const options = data => extensionPage('options.html', ['core.js', 'import.js', 'retention.js', 'options.js'], data);
const readBlob = (w, b) => new Promise(r => { const f = new w.FileReader(); f.onload = () => r(f.result); f.readAsText(b); });
const stored = chrome => JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(chrome.data).filter(([k]) => k.startsWith('l:')))));

async function exportFromPopup(withPrivate) {
  const p = popup(structuredClone(LISTINGS));
  await D.until(() => p.doc.querySelector('#list .item'));
  const $ = id => p.doc.getElementById(id);
  $('export').click();
  $('askCancel').click(); // Abbrechen: kein Download, keine Meldung
  assert.equal(p.blob(), null);
  assert.deepEqual(p.alerts, []);
  $('export').click();
  $('askChoice').value = withPrivate ? 'full' : 'clean';
  $('askOk').click();
  await D.until(() => p.blob());
  assert.deepEqual(p.alerts, []);
  return readBlob(p.w, p.blob());
}
async function importInto(open, text) {
  const p = open({});
  await D.sleep(20);
  const input = p.doc.getElementById('file');
  Object.defineProperty(input, 'files', { value: [{ size: text.length, text: async () => text }], configurable: true });
  await input.onchange({ target: input });
  assert.deepEqual(p.alerts, []);
  return stored(p.chrome);
}

for (const [name, open] of [['Popup', popup], ['Optionen', options]]) {
  test(`R6-176: Export mit Notizen → Import (${name}) ergibt identische Einträge`, { skip }, async () => {
    assert.deepEqual(await importInto(open, await exportFromPopup(true)), LISTINGS);
  });
  test(`R6-176: Export ohne Notizen → Import (${name}) ergibt die Einträge ohne Persönliches`, { skip }, async () => {
    const text = await exportFromPopup(false);
    assert.doesNotMatch(text, /Balkon|hostId|priceHistory/);
    assert.deepEqual(await importInto(open, text), I.sanitizeListings(LISTINGS));
  });
  test(`R6-176: Dateiauswahl abgebrochen (${name}) zeigt keine Meldung`, { skip }, async () => {
    const p = open({});
    await D.sleep(20);
    const input = p.doc.getElementById('file'), before = p.doc.body.textContent;
    Object.defineProperty(input, 'files', { value: [], configurable: true });
    await input.onchange({ target: input });
    assert.deepEqual(p.alerts, []);
    assert.equal(p.doc.body.textContent, before);
    assert.deepEqual(stored(p.chrome), {});
  });
}
