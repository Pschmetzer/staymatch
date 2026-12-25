// A9: Sehenswerter Ort je Viertel geht von der Web-App über die Brücke ins Panel.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const web = vm.createContext({});
for (const f of ['i18n.js', 'core.js', 'scoring.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8'), web);
const SM = web.StayMatch;

const poi = (name, dLat, wikidata, cat = 'sights') => ({ name, lat: 41.4 + dLat, lon: 2.17, cat, tags: wikidata ? { wikidata: 'Q1' } : {} });
const trip = (pois) => SM.tripOf({ city: 'Barcelona', nights: 2, ppl: [], wishes: [], pois, r: 800,
  areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.17, group: { total: 70, min: 30, scores: [] } }] });

test('A9: tripOf nimmt den bekannten Ort vor dem nächsten, nur Sehenswertes im Umkreis', () => {
  const pois = [poi('Nah', 0.001), poi('Bekannt', 0.004, true), poi('Fern', 0.05, true), poi('Bar', 0, true, 'party')];
  assert.equal(trip(pois).areas[0].poi, 'Bekannt');
  assert.equal(trip([pois[0]]).areas[0].poi, 'Nah');
  assert.equal(trip([pois[2]]).areas[0].poi, undefined);
});

test('A9: Brücke übernimmt den Ort gekürzt, das Viertel der Unterkunft trägt ihn', () => {
  const t = { savedAt: 1, areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.17, total: 70, min: 30, poi: 'P'.repeat(200) }] };
  const store = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'extension', 'bridge.js'), 'utf8'), {
    location: { origin: 'https://staymatch.pro' }, localStorage: { getItem: () => JSON.stringify(t) },
    chrome: { storage: { local: { set: o => Object.assign(store, o) } } }, window: { addEventListener() {} }, document: { documentElement: { dataset: {} } } });
  assert.equal(store.trip.areas[0].poi, 'P'.repeat(80));
  assert.equal(R.scoreListing({ id: '1', lat: 41.4, lon: 2.17, totalPrice: 100 }, { people: 1, areas: store.trip.areas }).area.poi, 'P'.repeat(80));
});
