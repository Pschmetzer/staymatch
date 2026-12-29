// Runde 5, R5-115 bis R5-124: Speicher, Reise, Unterkunftsseite, Sammlung, Tastenkürzel.
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

const ROOM = 'https://www.airbnb.de/rooms/4242?check_in=2026-05-01&check_out=2026-05-05&adults=2';
const roomBody = (extra = '') => `<head></head><h1>Loft</h1>
  <script type="application/ld+json">{"name":"Loft Gràcia","aggregateRating":{"ratingValue":"4.9","ratingCount":12},"geo":{"latitude":41.4,"longitude":2.15}}</script>${extra}`;
const text = (w, doc) => D.shadow(doc, 'sm-room')?.querySelector('.box')?.textContent || '';
const room = async (opts = {}) => {
  const p = D.makePage({ url: ROOM, body: roomBody(opts.extra), ...opts });
  assert.ok(await D.until(() => D.shadow(p.doc, 'sm-room')?.querySelector('textarea')), 'Panel da');
  return p;
};

test('R5-116: neue Reise wirkt auf der offenen Unterkunftsseite ohne Neuladen', { skip }, async () => {
  const p = await room();
  assert.ok(!text(p.w, p.doc).includes('Testviertel'));
  await p.chrome.storage.local.set({ trip: { savedAt: Date.now(), people: [{ name: 'A' }, { name: 'B' }], areas: [{ name: 'Testviertel', lat: 41.4, lon: 2.15, total: 88 }] } });
  assert.ok(await D.until(() => text(p.w, p.doc).includes('Testviertel')), 'Viertel steht im Panel');
});

const REVIEW = '<div data-review-id="1">Sehr laut in der Nacht, die Straße ist extrem laut gewesen.</div>';
const late = (p, html) => { const d = p.doc.createElement('div'); d.innerHTML = html; p.doc.body.appendChild(d); };
const stored = p => p.chrome.data['l:4242'];

test('R5-119: später nachgeladene Bewertungen werden noch gelesen', { skip }, async () => {
  const p = await room({ test: { roomRetry: 20 } });
  await D.sleep(150); // der einmalige zweite Versuch ist vorbei
  assert.ok(!stored(p).hints?.length);
  late(p, REVIEW);
  assert.ok(await D.until(() => stored(p).hints?.length), 'Stichworte gespeichert');
  assert.ok(await D.until(() => text(p.w, p.doc).includes(stored(p).hints[0].key)), 'im Panel'); // Hinweise sind Objekte mit key
  assert.equal(stored(p).visits, 1, 'kein zweiter Besuch');
});

test('R5-119: erneutes Lesen hält das Panel eingeklappt und öffnet ein geschlossenes nicht', { skip }, async () => {
  const p = await room({ test: { roomRetry: 20 } });
  await D.sleep(150);
  D.shadow(p.doc, 'sm-room').querySelector('.box').classList.add('min');
  late(p, REVIEW);
  assert.ok(await D.until(() => stored(p).hints?.length));
  await D.sleep(50);
  assert.ok(D.shadow(p.doc, 'sm-room').querySelector('.box').classList.contains('min'));
  p.doc.getElementById('sm-room').remove();
  late(p, REVIEW.replace('data-review-id="1"', 'data-review-id="2"'));
  await D.sleep(150);
  assert.equal(p.doc.getElementById('sm-room'), null);
});

test('R5-120: Nachtpreis im Buchungsbereich auch auf Griechisch (airbnb.gr)', () => {
  require('../extension/parse.js');
  for (const s of ['80 € ανά νύχτα', '€ 80 ανά βράδυ']) assert.equal(globalThis.StayMatchParse.bookPrice(s).night, 80, s);
});

test('R5-121: Kürzen behält den ersten Preis je Reisedatum und den neuesten', { skip }, async () => {
  const p = await room();
  const e = (ci, price) => ({ p: price, c: '€', ci, n: 4 });
  const history = [e('2026-05-01', 100), e('2026-07-01', 200), ...Array.from({ length: 40 }, (_, i) => e('2026-05-01', 101 + i))];
  const out = p.w.__STAYMATCH_TEST__.trimHistory(history);
  assert.equal(out.length, 30);
  assert.deepEqual([out[0].p, out[1].p, out.at(-1).p], [100, 200, 140]);
  const manyTrips = Array.from({ length: 35 }, (_, i) => e('trip' + i, i));
  assert.deepEqual([...p.w.__STAYMATCH_TEST__.trimHistory(manyTrips)].map(x => x.p), manyTrips.slice(5).map(x => x.p));
});

test('R5-122: „Gebucht“ verliert die gerade getippte Notiz nicht', { skip }, async () => {
  const p = await room({ test: { noteDelay: 5000, roomRetry: 100000 } });
  const box = () => D.shadow(p.doc, 'sm-room');
  const note = box().querySelector('textarea');
  note.value = 'Balkon zur Straße'; note.oninput();
  const booked = [...box().querySelectorAll('button')].find(b => b.textContent.includes('gebucht'));
  booked.click();
  assert.ok(await D.until(() => stored(p).booked));
  assert.equal(stored(p).note, 'Balkon zur Straße');
  assert.ok(await D.until(() => box().querySelector('textarea') !== note));
  assert.equal(box().querySelector('textarea').value, 'Balkon zur Straße');
});

test('R5-123: Überlauf verwirft die am längsten nicht gesehene Seite, Bild und propertyId bleiben', () => {
  require('../extension/pool.js');
  const { mergePool, MAX } = globalThis.StayMatchPool;
  const url = n => `https://www.airbnb.de/s/X/homes?items_offset=${n}`;
  const page = (p, n) => Array.from({ length: n }, (_, i) => ({ id: `${p}-${i}`, image: 'https://a0.muscache.com/x.jpg', propertyId: 'p' }));
  let pool = mergePool(null, url(0), page('a', MAX / 3), 1);
  pool = mergePool(pool, url(1), page('b', MAX / 3), 2);
  pool = mergePool(pool, url(2), page('c', MAX / 3), 3);
  pool = mergePool(pool, url(0), page('a', MAX / 3), 4); // zurückgeblättert: Seite a ist wieder frisch
  pool = mergePool(pool, url(3), page('d', MAX / 3), 5);
  const ids = Object.keys(pool.items);
  assert.equal(ids.length, MAX);
  assert.ok(ids.some(i => i.startsWith('a-')) && !ids.some(i => i.startsWith('b-')), 'b ist am ältesten');
  assert.ok(pool.items['a-0'].image && pool.items['a-0'].propertyId);
});

test('R5-124: ein chrome.commands-Kürzel löst dieselbe Aktion aus, fremde Absender nicht', { skip }, async () => {
  const chrome = D.chromeMock();
  let onMessage;
  chrome.runtime.id = 'sm';
  chrome.runtime.onMessage = { addListener: f => { onMessage = f; } };
  const p = await room({ chrome });
  onMessage({ type: 'sm-command', command: 'like' }, { id: 'fremd' });
  await D.sleep(30);
  assert.ok(!stored(p).vote);
  onMessage({ type: 'sm-command', command: 'like' }, { id: 'sm' });
  assert.ok(await D.until(() => stored(p).vote === 1));
});

test('IDEEN 351: ein Neuaufbau des Panels zeigt die getippte Notiz, 👍 danach behält sie', { skip }, async () => {
  const p = await room({ test: { noteDelay: 20, roomRetry: 100000 } });
  const box = () => D.shadow(p.doc, 'sm-room');
  const rebuild = async () => { const old = box().querySelector('textarea'); p.w.StayMatchContent.room.show(); assert.ok(await D.until(() => box().querySelector('textarea') !== old)); return box().querySelector('textarea'); };
  const type = v => { const n = box().querySelector('textarea'); n.value = v; n.oninput(); };
  type('Ruhiger Innenhof'); // noch nicht gespeichert
  assert.equal((await rebuild()).value, 'Ruhiger Innenhof');
  type('Ruhiger Innenhof, 3. Stock');
  assert.ok(await D.until(() => stored(p)?.note === 'Ruhiger Innenhof, 3. Stock'));
  assert.equal((await rebuild()).value, 'Ruhiger Innenhof, 3. Stock'); // nach dem Speichern nicht der alte Stand
  [...box().querySelectorAll('button')].find(b => b.textContent.includes('👍')).click();
  assert.ok(await D.until(() => stored(p).vote === 1));
  assert.equal(stored(p).note, 'Ruhiger Innenhof, 3. Stock');
});
