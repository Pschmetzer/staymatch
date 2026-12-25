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
