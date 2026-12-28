// A24: Grenzlage nennt beide Viertel mit ihren Werten.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

const areas = [{ name: 'Gràcia', total: 82, lat: 41.4, lon: 2.15 }, { name: 'Eixample', total: 64, lat: 41.403, lon: 2.15 }];
const spot = { lat: 41.401, lon: 2.15 };

test('areaFor: border nennt beide Viertel mit eigenem Wert, sonst fehlt es', () => {
  const a = R.areaFor(spot, areas);
  assert.deepEqual(a.border, [{ name: 'Gràcia', total: 82 }, { name: 'Eixample', total: 64 }]);
  assert.match(R.borderText(a), /zwischen Gràcia \(82\) und Eixample \(64\)/);
  assert.equal(R.areaFor(spot, [areas[0]]).border, undefined);
  assert.equal(R.areaFor(spot, [areas[0], { ...areas[1], name: 'Gràcia' }]).border, undefined);
  assert.ok(R.scoreListing({ id: '1', ...spot }, { areas, people: 2 }).info.some(x => /zwischen Gràcia \(82\)/.test(x)));
});

test('Unterkunftsseite zeigt die Grenzlage', { skip }, async () => {
  const chrome = D.chromeMock({ trip: { city: 'Barcelona', areas, people: [{}, {}], savedAt: Date.now() } });
  const ld = JSON.stringify({ name: 'Loft', geo: { latitude: spot.lat, longitude: spot.lon } });
  const r = D.makePage({ body: `<main><script type="application/ld+json">${ld}</script></main>`, url: 'https://www.airbnb.de/rooms/12345', chrome });
  const text = () => D.shadow(r.doc, 'sm-room')?.textContent || '';
  await D.until(() => /zwischen Gràcia/.test(text()));
  assert.match(text(), /zwischen Gràcia \(82\) und Eixample \(64\)/);
});
