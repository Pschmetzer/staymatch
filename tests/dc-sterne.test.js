// Backlog 180: Sterne 1–5 auf der Unterkunftsseite; sie setzen 👍/👎 mit.
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());
require('../extension/import.js');
const I = globalThis.StayMatchImport;

test('Sterne setzen die Stimme, 👎 verwirft unpassende Sterne, 2. Klick hebt auf', { skip }, async () => {
  const chrome = D.chromeMock();
  const { doc } = D.makePage({ chrome, url: 'https://www.airbnb.de/rooms/4242', body: '<h1>Loft</h1><script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>' });
  const btn = key => D.shadow(doc, 'sm-room')?.querySelector(`[data-key="${key}"]`);
  const stored = () => chrome.data['l:4242'];
  assert.ok(await D.until(() => btn('star5')));
  const click = async (key, done) => { btn(key).click(); assert.ok(await D.until(done), key); await D.sleep(30); };
  await click('star4', () => stored()?.stars === 4 && stored().vote === 1);
  assert.equal(btn('star4').getAttribute('aria-pressed'), 'true');
  assert.equal(btn('star3').textContent, '★');
  assert.equal(btn('star5').textContent, '☆');
  await click('star1', () => stored().stars === 1 && stored().vote === -1);
  await click('star3', () => stored().stars === 3 && stored().vote === 0);
  await click('dislike', () => stored().vote === -1 && !('stars' in stored()));
  await click('star2', () => stored().stars === 2);
  await click('star2', () => !('stars' in stored()) && stored().vote === 0);
});

test('Import: Sterne nur 1–5, neuere Stimme gewinnt gegen alte Sterne', () => {
  assert.equal(I.parseImport(JSON.stringify({ listings: { 1: { id: '1', stars: 9 } } })).entries[0].stars, undefined);
  const old = { id: '1', lastSeen: 1, stars: 5, vote: 1 };
  assert.equal(I.mergeListing(old, { id: '1', lastSeen: 2, vote: -1 }).stars, undefined);
  assert.equal(I.mergeListing(old, { id: '1', lastSeen: 2 }).stars, 5);
  const three = I.mergeListing(old, { id: '1', lastSeen: 2, stars: 3, vote: 0 });
  assert.deepEqual([three.stars, three.vote], [3, 0]);
});
