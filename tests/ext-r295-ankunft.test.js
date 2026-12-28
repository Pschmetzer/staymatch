// IDEEN 294/295: Ankunft aus dem Viertel-Finder auf der Unterkunftsseite
const test = require('node:test');
const assert = require('node:assert/strict');
let D; try { D = require('./helpers/dom.js'); } catch { D = null; }
const skip = D?.JSDOM ? false : 'jsdom fehlt (cd tests && npm ci)';
if (D) test.after(() => D.closeAll());

const LD = '<script type="application/ld+json">{"name":"Loft","aggregateRating":{"ratingValue":"4.9","ratingCount":12}}</script>';
const section = (id, lines) => `<div data-section-id="${id}">${lines.map(l => `<div>${l}</div>`).join('')}</div>`;
const panel = async (arrival, body) => {
  const p = D.makePage({ url: 'https://www.airbnb.de/rooms/4242', body: LD + body, chrome: D.chromeMock({ trip: { savedAt: Date.now(), arrival, people: [], areas: [] } }) });
  const box = () => D.shadow(p.doc, 'sm-room')?.querySelector('.box');
  assert.ok(await D.until(box));
  return box().textContent;
};
const RULES = section('POLICIES_DEFAULT', ['Hausregeln', 'Check-in: 15:00 bis 22:00 Uhr']);
const amen = extra => section('AMENITIES_DEFAULT', ['WLAN', 'Küche', ...extra]);

test('294: zu spät und zu früh werden gemeldet', { skip }, async () => {
  assert.match(await panel('23:15', RULES), /Ankunft gegen 23:15 Uhr, Check-in nur bis 22:00 Uhr/);
  assert.match(await panel('11:00', RULES), /Check-in erst ab 15:00 Uhr/);
  assert.match(await panel('16:00', RULES), /16:00 Uhr passt/);
});

test('295: späte Ankunft fragt nach Self-Check-in', { skip }, async () => {
  assert.match(await panel('21:30', amen([])), /kein Self-Check-in angegeben/);
  assert.match(await panel('21:30', amen(['Schlüsselbox'])), /Self-Check-in ist angegeben/);
  assert.doesNotMatch(await panel('14:00', amen([])), /Self-Check-in ist|kein Self-Check-in angegeben/);
});
