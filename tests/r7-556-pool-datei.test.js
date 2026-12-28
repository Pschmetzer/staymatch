// R7-556: Suchergebnisse zweier Freunde zusammenlegen (Pool als Datei). Synthetische Daten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
require('../extension/core.js');
require('../extension/pool.js');
const { StayMatchPool: P } = globalThis;
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

const URL_A = 'https://www.airbnb.de/s/Gracia--Barcelona/homes?checkin=2026-05-01&checkout=2026-05-03&adults=4';
const URL_B = 'https://www.airbnb.de/s/El-Born--Barcelona/homes?checkin=2026-05-01&checkout=2026-05-03&adults=4';
const stay = (id, extra = {}) => ({ id, title: 'Wohnung ' + id, totalPrice: 100, isTotal: false, currency: '€', rating: 4.8, reviewCount: 40, lat: 41.4, lon: 2.16, ...extra });

test('Pool-Datei: nur frische Sammlung, ohne Such-Adresse, Ausgeblendetes und Airbnb-Herz', () => {
  const pool = { ...P.mergePool(null, URL_B, [stay('1', { wishlisted: true }), stay('2')], 1000), hidden: ['2'] };
  const file = P.exportPool(pool, 2000);
  assert.deepEqual(file.items.map(x => x.id), ['1']);
  assert.ok(!('wishlisted' in file.items[0]) && !('page' in file.items[0]));
  assert.deepEqual([file.checkin, file.checkout, file.adults], ['2026-05-01', '2026-05-03', 4]);
  assert.ok(!JSON.stringify(file).includes('El-Born'));
  assert.equal(P.exportPool(pool, 1000 + P.TTL), null);
  assert.equal(P.exportPool(null), null);
});

test('Pool-Datei lesen: fremde Felder und Adressen fallen weg, andere Dateien werden nicht angefasst', () => {
  assert.equal(P.parsePool('{"format":"staymatch-merkliste"}'), null);
  assert.equal(P.parsePool('kein json'), null);
  const got = P.parsePool(JSON.stringify({ format: 'staymatch-pool', version: 1, checkin: '<x>', items: [
    { id: '7', title: 'A', totalPrice: '9', rating: 4.5, image: 'https://evil.example/x.jpg', images: ['https://a0.muscache.com/a.jpg', 'javascript:1'], note: 'x', __proto__x: 1 },
    { id: 'abc' }, null] }), 5);
  assert.equal(got.checkin, '');
  assert.deepEqual(got.items, { 7: { id: '7', title: 'A', rating: 4.5, images: ['https://a0.muscache.com/a.jpg'] } });
  assert.deepEqual(P.parsePool('{"format":"staymatch-pool","version":9,"items":[{"id":"1"}]}').items, {});
});

test('Zusammenlegen: gleiche Daten und Gegend; dein Stand gewinnt', () => {
  const own = P.mergePool(null, URL_A, [stay('1'), stay('2')], 1000);
  const friend = P.parsePool(JSON.stringify(P.exportPool(P.mergePool(null, URL_B, [stay('2', { totalPrice: 5 }), stay('3', { lat: 41.38 }), stay('4', { lat: 48.1, lon: 11.6 })], 1000), 1000)), 1000);
  const r = P.withFriend(own, friend, URL_A, 2000);
  assert.deepEqual(r.ids, ['3']);
  assert.deepEqual(Object.keys(r.items), ['1', '2', '3']);
  assert.equal(r.items[2].totalPrice, 100);
  assert.equal(P.withFriend(own, friend, URL_A.replace('05-03', '05-04'), 2000).reason, 'dates');
  assert.deepEqual(P.withFriend(own, friend, URL_A, 1000 + P.FRIEND_TTL).ids, []);
  const far = { ...friend, items: { 4: friend.items[4] } };
  assert.equal(P.withFriend(own, far, URL_A, 2000).reason, 'area');
});

test('Suchseite: die Datei eines Freundes wird mitgerankt, nicht in die eigene Sammlung geschrieben, und ist entfernbar', { skip }, async () => {
  const friendPool = { at: Date.now(), checkin: '2026-05-01', checkout: '2026-05-03', adults: 2, items: { 999: stay('999', { title: 'Loft vom Freund', lat: null, lon: null }) } };
  const chrome = chromeMock({ friendPool });
  const { doc } = makePage({ body: searchBody(), url: URL_A, chrome });
  const box = await until(() => { const b = shadow(doc, 'sm-search')?.querySelector('.box'); return /aus der Datei eines Freundes/.test(b?.textContent) && b; });
  assert.match(box.textContent, /1 Unterkunft aus der Datei eines Freundes wird mitgerankt\. Die Preise aus der Datei gelten für 2 Erwachsene/);
  await until(() => chrome.data.pool);
  assert.ok(!chrome.data.pool.items['999']);
  box.querySelector('[data-sm="friendpool"]').click();
  await until(() => !chrome.data.friendPool && !/Datei eines Freundes/.test(shadow(doc, 'sm-search').querySelector('.box').textContent));
});

test('Popup und Optionen: Datei speichern und einlesen', { skip }, async () => {
  const page = (name, scripts, data) => {
    const chrome = chromeMock(data);
    const dom = new D.JSDOM(fs.readFileSync(path.join(D.EXT, name + '.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url: `chrome-extension://x/${name}.html` });
    const w = dom.window; w.chrome = chrome; D.track(w);
    for (const s of scripts) w.eval(D.src(s));
    return { w, chrome, doc: w.document };
  };
  const a = page('popup', ['core.js', 'rank.js', 'extras.js', 'pool.js', 'import.js', 'popup.js'], { pool: P.mergePool(null, URL_B, [stay('5')]) });
  let blob = null;
  a.w.URL.createObjectURL = b => { blob = b; return 'blob:x'; };
  a.w.HTMLAnchorElement.prototype.click = () => {};
  a.doc.getElementById('poolExport').click();
  await until(() => blob);
  assert.match(a.doc.getElementById('poolInfo').textContent, /1 Unterkunft gespeichert/);
  const text = await blob.text();

  const b = page('options', ['core.js', 'retention.js', 'reminders.js', 'pool.js', 'import.js', 'options.js'], {});
  const input = b.doc.getElementById('file');
  Object.defineProperty(input, 'files', { value: [{ size: text.length, text: async () => text }] });
  input.dispatchEvent(new b.w.Event('change'));
  await until(() => b.chrome.data.friendPool);
  assert.deepEqual(Object.keys(b.chrome.data.friendPool.items), ['5']);
  assert.match(b.doc.getElementById('out').textContent, /Suchergebnisse eines Freundes übernommen \(1\)/);
});
