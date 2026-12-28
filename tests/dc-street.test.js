// IDEEN 498: Links zu Street View und Mapillary auf der Unterkunftsseite.
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

const panel = async ld => {
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', body: `<script type="application/ld+json">${JSON.stringify({ name: 'Loft', ...ld })}</script>` });
  const box = () => D.shadow(p.doc, 'sm-room')?.querySelector('.box');
  assert.ok(await D.until(box));
  return box();
};

test('Mit Koordinaten: beide Links in neuem Tab, als ungefähr gekennzeichnet', { skip }, async () => {
  const box = await panel({ geo: { latitude: 41.4, longitude: 2.16 } });
  assert.match(box.textContent, /Straße ansehen \(ungefähre Lage\): Street View · Mapillary/);
  const links = [...box.querySelectorAll('a')].filter(a => /google\.com\/maps|mapillary/.test(a.href));
  assert.deepEqual(links.map(a => a.href), [
    'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=41.4,2.16',
    'https://www.mapillary.com/app/?lat=41.4&lng=2.16&z=17']);
  for (const a of links) assert.equal(a.target, '_blank');
});

test('Ohne Koordinaten keine Zeile', { skip }, async () => {
  assert.doesNotMatch((await panel({})).textContent, /Straße ansehen/);
});
