// R6-142 bis R6-152: Titel, Import, Export-Menü, CSV, Brücke, Domains. Synthetische Seiten, kein echtes Airbnb.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, until } = D;
test.after(D.closeAll);

for (const [og, want] of [
  ['Loft am Park - Wohnungen zur Miete in Berlin, Berlin, Deutschland - Airbnb', 'Loft am Park'],
  ['Loft - mit Balkon - Ferienwohnungen in Berlin – Airbnb', 'Loft - mit Balkon'],
  ['Loft - mit Balkon - Airbnb', 'Loft - mit Balkon'],
  ['Loft - mit Balkon', 'Loft - mit Balkon'],
]) {
  test(`R6-142: Titel „${og}“`, { skip }, async () => {
    const chrome = chromeMock();
    makePage({ head: `<meta property="og:title" content="${og}">`, body: `<meta property="og:title" content="${og}"><main></main>`, url: 'https://www.airbnb.de/rooms/12345', chrome });
    await until(() => chrome.data['l:12345']);
    assert.equal(chrome.data['l:12345'].title, want);
  });
}

const vm = require('node:vm');
const ctx = {}; vm.createContext(ctx);
for (const f of ['i18n.js', 'strings.js', 'import.js']) vm.runInContext(D.src(f), ctx);
const I = ctx.StayMatchImport;

test('R6-143: Import übernimmt nur bekannte Felder mit passendem Typ und begrenzter Länge', () => {
  const file = { format: 'staymatch-merkliste', version: 1, trip: { savedAt: 5, city: 'R'.repeat(500), muell: 'x', people: [{ name: 'A', type: 'adult', muell: 1 }] },
    listings: { a: { id: '5', title: 'T'.repeat(9000), rating: 'viel', hints: 'kein Feld', muell: 'x'.repeat(100), pricePerNight: '80', note: 'n', booked: { at: 1, why: 'nein', muell: 2 }, priceHistory: [{ t: 1, p: 2, muell: 3 }, 'x'], extra: { kitchen: 2 } } } };
  const r = I.parseImport(JSON.stringify(file));
  const e = JSON.parse(JSON.stringify(r.entries[0]));
  assert.equal(e.title.length, 300);
  for (const k of ['rating', 'hints', 'muell']) assert.ok(!(k in e), k);
  assert.equal(e.pricePerNight, 80); assert.equal(e.note, 'n'); assert.deepEqual(e.extra, { kitchen: 2 });
  assert.deepEqual(e.booked, { at: 1 }); assert.deepEqual(e.priceHistory, [{ t: 1, p: 2 }]);
  const trip = JSON.parse(JSON.stringify(r.trip));
  assert.equal(trip.city.length, 80); assert.ok(!('muell' in trip)); assert.deepEqual(trip.people, [{ name: 'A', type: 'adult' }]);
});

test('R6-143: ein voller eigener Eintrag übersteht Export und Import unverändert', () => {
  const full = { id: '1', url: 'u', image: 'i', title: 'Loft', locality: 'Mitte', city: 'Berlin', hostId: '9', rating: 4.9, reviewCount: 3, lat: 1, lon: 2, pricePerNight: 90, stayTotal: 360, wasPrice: 100, photoCount: 12, reviewsRead: 2, hostReviews: 40,
    beds: 2, bedrooms: 1, baths: 1, sleeps: 4, bedKinds: { double: 1 }, visits: 3, vote: 1, voteAt: 7, firstSeen: 1, lastSeen: 2, schema: 2, currency: '€', checkin: '2026-05-01', checkout: '2026-05-05', note: 'n', hints: ['h'], scamSignals: ['s'], luxuryAmenities: ['sauna'], reviewTexts: ['r'], tags: ['Plan A'],
    houseRules: { noParties: true, quietHours: { from: 22, to: 7 } }, amenities: { ac: true }, cancellation: { kind: 'free', until: null }, hostInfo: { superhost: true }, touristTax: { mentioned: false }, extra: { features: { a: true }, rules: 3 }, subRatings: { clean: 4.8 }, lastMinute: true,
    priceHistory: [{ t: 1, p: 90, c: '€', ci: '2026-05-01', n: 4 }], booked: { at: 1, checkin: '2026-05-01', checkout: '2026-05-05', nights: 4, people: 2, total: 360, currency: '€', why: ['w'], cancel: 'ja' } };
  const r = I.parseImport(JSON.stringify({ format: 'staymatch-merkliste', version: 1, listings: { 1: full } }), { isRoomUrl: () => true, isCdnImage: () => true });
  assert.deepEqual(JSON.parse(JSON.stringify(r.entries[0])), full);
});

function page(name, data) {
  const chrome = chromeMock(data);
  const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, name + '.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: `chrome-extension://x/${name}.html` });
  const w = dom.window; w.chrome = chrome; D.track(w);
  const src = [...fs.readFileSync(path.join(D.EXT, name + '.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  for (const f of src) w.eval(D.src(f));
  return { w, chrome, doc: w.document };
}
for (const name of ['popup', 'options']) {
  test(`R6-144: ${name}: abgebrochener Dateidialog meldet nichts, danach ist eine Datei wählbar`, { skip }, async () => {
    const { w, doc } = page(name);
    const input = doc.getElementById('file'), said = []; w.alert = m => said.push(m);
    Object.defineProperty(input, 'files', { value: [], configurable: true });
    await input.onchange({ target: input });
    assert.deepEqual(said, []);
    assert.equal(doc.getElementById('out')?.textContent || '', '');
  });
}

test('R6-145: Menü statt Dialog: Fokus, Esc und Abbrechen ändern nichts, zweiter Klick schließt', { skip }, async () => {
  const { w, doc, chrome } = page('popup', { 'l:1': { id: '1' } });
  await until(() => doc.getElementById('list').children.length);
  w.prompt = w.confirm = () => { throw new Error('Dialog benutzt'); };
  const $ = id => doc.getElementById(id);
  $('wipe').click();
  assert.equal($('ask').hidden, false); assert.equal($('wipe').getAttribute('aria-expanded'), 'true'); assert.equal(doc.activeElement, $('askChoice'));
  $('askChoice').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal($('ask').hidden, true); assert.equal(doc.activeElement, $('wipe'));
  $('wipe').click(); $('askCancel').click(); assert.equal($('ask').hidden, true);
  $('csv').click(); $('csv').click(); assert.equal($('ask').hidden, true); assert.equal($('csv').getAttribute('aria-expanded'), 'false');
  $('wipe').click(); $('export').click();
  assert.equal($('wipe').getAttribute('aria-expanded'), 'false'); assert.equal($('askBackupRow').hidden, true);
  assert.ok(chrome.data['l:1']);
});

for (const [name, button] of [['popup', 'export'], ['options', 'exportClean']]) {
  test(`R6-146: ${name}: die Blob-Adresse wird nach dem Download freigegeben`, { skip }, async () => {
    const { w, doc } = page(name, { 'l:1': { id: '1' } });
    const freed = [];
    w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = u => freed.push(u); w.HTMLAnchorElement.prototype.click = () => {};
    doc.getElementById(button).click();
    if (name === 'popup') doc.getElementById('askOk').click();
    await until(() => freed.length, 3000);
    assert.deepEqual(freed, ['blob:x']);
  });
}

for (const [lang, rating, price] of [['de', '"4,9"', '"89,5"'], ['en', '"4.9"', '"89.5"']]) {
  test(`R6-147: CSV auf ${lang} mit passendem Dezimalzeichen`, { skip }, async () => {
    const { w, doc } = page('popup', { settings: { lang }, 'l:1': { id: '1', title: 'Loft 2.0', rating: 4.9, pricePerNight: 89.5 } });
    await until(() => doc.getElementById('list').children.length);
    let blob; w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; w.HTMLAnchorElement.prototype.click = () => {};
    doc.getElementById('csv').click(); doc.getElementById('askOk').click();
    const text = await new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(blob); });
    for (const x of [rating, price, '"Loft 2.0"']) assert.ok(text.includes(x), x + ' in ' + text);
  });
}
