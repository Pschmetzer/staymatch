// A9: Sehenswürdigkeit je Viertel über die Brücke, Abstand und POI auf der Unterkunftsseite.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);
require('../extension/import.js');
require('../web/core.js');
require('../web/scoring.js');
const SM = globalThis.StayMatch;

test('Web-App: je Viertel die bekannteste Sehenswürdigkeit (Wikidata vor näher), ohne Treffer kein Feld', () => {
  const area = (name, lat) => ({ name, lat, lon: 2, group: { total: 80, min: 70, scores: [70] } });
  const sight = (name, lat, tags = {}) => ({ name, lat, lon: 2, cat: 'sights', tags });
  const pois = [sight('Brunnen', 41.0001), sight('Dom', 41.003, { wikidata: 'Q1' }), sight('', 41), sight('Fern', 41.05, { wikidata: 'Q2' }), { name: 'Bar', lat: 41, lon: 2, cat: 'party', tags: {} }];
  const t = SM.tripOf({ ppl: [], areas: [area('A', 41), area('B', 42)], pois, r: 800 });
  assert.equal(t.areas[0].poi, 'Dom');
  assert.ok(Math.abs(t.areas[0].poiM - 334) < 5);
  assert.ok(!('poi' in t.areas[1]));
});

test('Brücke und Import übernehmen poi/poiM begrenzt', async () => {
  const trip = { savedAt: 1, areas: [{ name: 'A', total: 80, poi: 'x'.repeat(90), poiM: 300 }, { name: 'B', total: 70, poi: 5, poiM: -1 }] };
  const chrome = D.chromeMock({});
  vm.runInNewContext(D.src('bridge.js'), { chrome, localStorage: { getItem: () => JSON.stringify(trip) }, window: { addEventListener() {} }, document: { documentElement: { dataset: {} } } });
  await D.until(() => chrome.data.trip);
  const [a, b] = chrome.data.trip.areas;
  assert.equal(a.poi.length, 60);
  assert.equal(a.poiM, 300);
  assert.ok(!('poi' in b) && !('poiM' in b));
  const imported = globalThis.StayMatchImport.parseImport(JSON.stringify({ listings: {}, trip })).trip;
  assert.equal(imported.areas[0].poi.length, 60);
});

test('Unterkunftsseite: Abstand zum Viertelzentrum und Sehenswürdigkeit', { skip }, async () => {
  const room = '<main><script type="application/ld+json">{"name":"Loft","latitude":41.4,"longitude":2.16}</script><div data-testid="book-it-default">100 € pro Nacht</div></main>';
  // die Lage kennt die Unterkunftsseite aus der gemerkten Suche
  const chrome = D.chromeMock({ 'l:12345': { id: '12345', lat: 41.4, lon: 2.16 }, trip: { savedAt: Date.now(), areas: [{ name: 'Gràcia', lat: 41.403, lon: 2.16, total: 80, poi: 'Park <b>Güell</b>', poiM: 320 }] } });
  const { doc } = D.makePage({ body: room, url: 'https://www.airbnb.de/rooms/12345', chrome });
  const box = () => D.shadow(doc, 'sm-room')?.querySelector('.box');
  await D.until(() => box()?.querySelector('.poi'));
  assert.match(box().querySelector('.dist').textContent, /vom Zentrum von Gràcia/);
  assert.equal(box().querySelector('.poi').textContent, '📍 Sehenswert in Gràcia: Park <b>Güell</b> (300 m vom Zentrum)');
  assert.ok(!box().querySelector('.poi b'));
});
