// Backlog R6-1 bis R6-10: Luxus-Erkennung. Läuft mit: node --test tests/r6-luxus.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/rank.js');
const R = globalThis.StayMatchRank;
const lux = (title, extra, ctx) => R.luxuryInfo({ kind: 'Wohnung', title, ...extra }, ctx);

test('R6-1: „Resort“ und „Boutique“ sind schwach, „Myriad“ ist kein Riad', () => {
  assert.equal(lux('Zimmer nahe Resort').state, null);
  assert.equal(lux('Boutique Wohnung').state, null);
  assert.equal(lux('Myriad Lights').state, null);
  assert.equal(lux('Resort mit Pool').state, true);
  assert.equal(lux('Riad in der Medina').state, true);
});

test('R6-2: neue Wörter, mehrdeutige nur zu zweit', () => {
  assert.equal(lux('Chalet ski-in ski-out').state, true);
  for (const w of ['Manor', 'Estate', 'Finca', 'Chef']) {
    assert.equal(lux(`${w} am Wald`).state, null, w);
    assert.equal(lux(`${w} mit Pool`).state, true, w);
  }
  assert.equal(lux('Real estate, Pool').state, null);
  assert.equal(lux('Ski in Zermatt').state, null);
});

test('R6-3: mehr Hinweise geben eine höhere Stufe und eine höhere Wertung', () => {
  const pent = { id: 'p', kind: 'Wohnung', title: 'Penthouse mit Pool', baths: 5, bedrooms: 3 };
  const villa = { id: 'v', kind: 'Unterkunft', title: 'Villa' };
  assert.ok(R.luxuryInfo(pent).level > R.luxuryInfo(villa).level);
  assert.equal(R.luxuryInfo(villa).level, 0.7);
  assert.equal(lux('Private Pool').level, 0.7, 'ein Merkmal zählt einmal');
  assert.ok(R.luxuryInfo(pent).level <= 1);
  const v = l => R.wishScore(l, ['luxury'], {}).value;
  assert.ok(v(pent) > v(villa) && v(villa) >= 0.85);
  assert.equal(R.luxuryInfo({ title: 'Neu', badges: ['Luxe'] }).level, 0.9);
  assert.equal(R.wishScore({ title: 'Studio' }, ['luxury'], {}).value, null, 'unbekannt bleibt unbekannt');
});

test('R6-5: im Luxus-Modus ist nahe am Budget am besten', () => {
  const p = r => R.priceScore(r * 1000, 1000, true);
  assert.equal(p(0.8), 1);
  assert.equal(p(1), 1);
  assert.ok(p(0.5) < p(0.8));
  assert.ok(p(0.1) >= 0.75, 'günstig gilt nicht als „über Budget“');
  for (let r = 1.03; r < 1.6; r += 0.01) assert.equal(p(r), R.priceScore(r * 1000, 1000), `über Budget unverändert bei ${r}`);
  let prev = p(0);
  for (let r = 0.01; r < 1.6; r += 0.01) { assert.ok(Math.abs(p(r) - prev) <= 0.11, `Sprung bei ${r}`); prev = p(r); }
  const l = { totalPrice: 90, isTotal: false };
  const ctx = { budgetPerNight: 100, areas: [] };
  assert.ok(R.scoreListing(l, { ...ctx, wishes: ['luxury'] }).parts.price > R.scoreListing(l, ctx).parts.price);
});

test('R6-6: Wünsche wiegen mit „Luxus“ mehr', () => {
  assert.equal(R.weightsFor(2, ['luxury']).wishes, 0.3);
  assert.equal(R.weightsFor(2, ['quiet']).wishes, 0.2);
});

test('R6-7: Luxe, Plus und „Seltener Fund“ als Kennzeichnung', () => {
  require('../extension/parse.js');
  const P = globalThis.StayMatchParse;
  assert.deepEqual(P.tierBadges(['Airbnb Luxe', 'Rare find', 'Wohnung mit Plus-Ausstattung']), ['Luxe', 'Seltener Fund']);
  assert.deepEqual(P.tierBadges(['Plus']), ['Plus']);
  assert.equal(lux('Neu', { badges: ['Luxe'] }).level, 0.9);
  assert.equal(lux('Neu', { badges: ['Plus'] }).state, true);
  assert.equal(lux('Neu', { badges: ['Seltener Fund'] }).state, null, 'selten heißt nicht Luxus');
  assert.equal(lux('Suite', { badges: ['Seltener Fund'] }).state, null);
  assert.ok(lux('Neu', { badges: ['Plus'] }).words.includes('Plus'));
});

test('R6-9: Luxus-Ausstattung von der Unterkunftsseite zählt in der Suche', () => {
  require('../extension/parse.js');
  const P = globalThis.StayMatchParse;
  assert.deepEqual(P.luxuryAmenities('Sauna\nWhirlpool\nInnenkamin\nFitnessraum\nMeerblick\nKlimaanlage in jedem Raum\nPrivatstrand\nConcierge\nWeinkühlschrank'),
    ['sauna', 'whirlpool', 'fireplace', 'gym', 'seaview', 'aircon', 'beach', 'concierge', 'winecooler']);
  assert.deepEqual(P.luxuryAmenities('Kein Whirlpool · Sauna nicht vorhanden · Strandzugang · Klimaanlage'), []);
  const known = a => ({ known: new Map([['1', { id: '1', luxuryAmenities: a }]]) });
  const l = { id: '1', kind: 'Wohnung', title: 'Neu' };
  assert.equal(R.luxuryInfo(l, known(['gym'])).state, null, 'ein Merkmal allein reicht nicht');
  const four = R.luxuryInfo(l, known(['whirlpool', 'gym', 'concierge', 'winecooler']));
  assert.equal(four.state, true);
  assert.ok(four.words.length === 4);
  const sauna = { id: '1', kind: 'Wohnung', title: 'Mit Sauna' };
  assert.equal(R.luxuryInfo(sauna, known(['sauna'])).level, R.luxuryInfo(sauna, {}).level, 'Titel und Seite nicht doppelt');
});

test('R6-10: viele Bäder je Schlafzimmer sind ein Luxus-Hinweis', () => {
  const flat = { kind: 'Wohnung', title: 'Suite' };
  assert.equal(R.luxuryInfo({ ...flat, baths: 3, bedrooms: 3 }).state, true);
  assert.equal(R.luxuryInfo({ ...flat, baths: 2, bedrooms: 2 }).state, null);
  assert.equal(R.luxuryInfo({ ...flat, baths: 3, bedrooms: 4 }).state, null);
});
