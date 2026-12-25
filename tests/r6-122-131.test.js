// Backlog R6-122 bis R6-131: Wertung des Plugins
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const { StayMatchRank: R, StayMatchHints: H, StayMatchExtras: X } = globalThis;

test('R6-122: ohne bekannte Teile weniger als 50, Datenlage als Vergleichszeile', () => {
  const none = R.scoreListing({ id: '1' }, {});
  assert.equal(none.coverage.have, 0);
  assert.ok(none.score < 45, String(none.score));
  const rows = R.compareRows([{ id: '1', rank: none }], {});
  assert.equal(rows.find(r => r.label === 'Datenlage').cells[0], '0/6');
});

test('R6-123: eine Preiszeile für Panel und Liste', () => {
  const base = { id: '1', totalPrice: 100, currency: '€', isTotal: false };
  const ok = R.scoreListing(base, { nights: 2, budget: 400 });
  assert.equal(ok.priceLine.warn, false);
  assert.equal(ok.why.filter(x => x === ok.priceLine.text).length, 1);
  const over = R.scoreListing(base, { nights: 2, budget: 100 });
  assert.equal(over.priceLine.warn, true);
  assert.ok(over.warn.includes(over.priceLine.text));
  assert.equal(R.scoreListing({ id: '2' }, {}).priceLine, null);
});

test('R6-125: „im Budget“ reicht bis etwa 2 % drüber', () => {
  const inBudget = price => R.filterListings(R.rankListings([{ id: '1', totalPrice: price, isTotal: true, currency: '€' }], { budget: 1000 }), { inBudget: true }).length;
  assert.equal(inBudget(1019), 1);
  assert.equal(inBudget(1030), 0);
  assert.equal(R.PRICE_OK, 0.75);
});

test('R6-126: Gleichstand unabhängig von der Eingangsreihenfolge', () => {
  const mk = (id, rating, reviewCount) => ({ id, rating, reviewCount });
  // gleiche Punkte, Preis unbekannt: mehr Belege zuerst, sonst nach Id
  const list = [mk('c', null, null), mk('b', null, null), mk('a', null, null)];
  const ids = l => R.rankListings(l, {}).map(x => x.id).join('');
  assert.equal(ids(list), 'abc');
  assert.equal(ids([...list].reverse()), 'abc');
  const rated = [mk('x', 5, 1000), mk('y', 5, 2000)];
  const out = R.rankListings(rated, {});
  if (out[0].rank.score === out[1].rank.score) assert.equal(out[0].id, 'y');
});

test('R6-127: unter 10 Bewertungen steht ein Hinweis, nicht doppelt', () => {
  const warn = (rating, reviewCount) => R.scoreListing({ id: '1', rating, reviewCount }, {}).warn.filter(x => /Bewertung/.test(x));
  assert.deepEqual(warn(4.7, 3), ['nur 3 Bewertungen']);
  assert.deepEqual(warn(4.7, 1), ['nur 1 Bewertung']);
  assert.deepEqual(warn(4.7, 10), []);
  assert.equal(warn(5, 3).length, 1);
});

test('R6-128: Wünsche zu Klima, Treppen, Bett und Inserat greifen auf die Stichworte, deutsch und englisch', () => {
  const I = globalThis.StayMatchI18n;
  const cases = {
    quiet: ['laut', 'thinwalls', 'Baustelle'], clean: ['schmutzig'], wifi: ['WLAN', 'WLAN defekt'], aircon: ['noac', 'Klimaanlage laut'],
    stairs: ['Treppen', 'noelevator'], bed: ['Bett unbequem', 'Matratze schlecht'], asListed: ['anders als im Inserat'],
  };
  for (const [wish, ids] of Object.entries(cases)) for (const id of ids) for (const lang of ['de', 'en'])
    assert.equal(R.reviewConflicts([`⚠️ ${I.DICT[lang][`hints.l.${id}`]}`], [wish]).length, 1, `${wish} ${id} ${lang}`);
  assert.deepEqual(R.reviewConflicts(['👍 wenig Treppen'], ['stairs']), []);
  assert.equal(R.reviewConflicts(H.reviewHints('Kein Aufzug.'), ['stairs']).length, 1);
});

test('R6-129: Wünsche Haustiere und Aufzug aus der Unterkunftsseite', () => {
  const { pets, elevator } = X.EXTRA_WISHES;
  assert.equal(pets.check(X.roomExtras({ rules: 'Haustiere erlaubt' })), true);
  assert.equal(pets.check(X.roomExtras({ rules: 'Keine Haustiere erlaubt' })), false);
  assert.equal(pets.check(X.roomExtras({ rules: 'No pets' })), false);
  assert.equal(pets.check(X.roomExtras({ rules: 'Check-in ab 15 Uhr' })), null);
  assert.equal(pets.check(null), null);
  assert.equal(elevator.check(X.roomExtras({ amen: 'Aufzug\nWLAN' })), true);
  assert.equal(elevator.check(X.roomExtras({ amen: 'WLAN' })), false);
  assert.deepEqual(X.wishesFromSentence('mit Hund und Aufzug').wishes.sort(), ['elevator', 'pets']);
  assert.ok(!X.wishesFromSentence('haustierfrei').wishes.includes('pets'));
});

test('R6-130: kein zweiter Abzug für gewerbliche Gastgeber bei Wunsch „kein Gewerbe“', () => {
  const l = { id: '1', pro: true, rating: 4.8, reviewCount: 50 };
  // Preis und Betten dazu: unter 3 Teilen käme die Abwertung aus R5-105 in adjust dazu
  const full = { ...l, totalPrice: 100, isTotal: true, beds: 2 }, ctx = { budget: 200, people: 2 };
  assert.equal(R.scoreListing(full, ctx).adjust, -2);
  const r = R.scoreListing(full, { ...ctx, wishes: ['private'] });
  assert.equal(r.adjust, 0);
  assert.ok(r.warn.includes('Gewerblicher Gastgeber'));
});

test('R6-131: Vergleichszeile „Betten“ zeigt die Schlafplätze wie das Panel', () => {
  const cell = l => R.compareRows(R.rankListings([l], { people: 4 }), { people: 4 }).find(r => r.label === 'Betten').cells[0];
  assert.equal(cell({ id: '1', beds: 2, sleeps: 4 }), '4 Schlafplätze');
  assert.equal(cell({ id: '2', beds: 2 }), '2');
  assert.equal(cell({ id: '3' }), '–');
});

test('Review zu #171: Wünsche aus Satz und Unterkunftsseite', () => {
  const w = s => X.wishesFromSentence(s).wishes.filter(k => k === 'pets' || k === 'elevator').sort();
  assert.deepEqual(w('hundert Euro, Skilift, ski lift'), []);
  assert.deepEqual(w('ohne Hund, ohne Aufzug'), []);
  assert.deepEqual(w('no dog, without a lift, keinen Aufzug'), []);
  assert.deepEqual(w('Lift und Hunde'), ['elevator', 'pets']);
  assert.equal(X.roomExtras({ desc: 'Haustiere erlaubt' }).pets, true);
  assert.equal(X.roomExtras({ rules: 'Pets are not allowed' }).pets, false);
  assert.equal(X.EXTRA_WISHES.elevator.check(X.roomExtras({ desc: 'Ski lift nearby', amen: 'WLAN' })), false);
});

test('Review zu #171: verneinte und bettfremde Stichworte verletzen keinen Wunsch', () => {
  const bad = (text, wish) => R.reviewConflicts(H.reviewHints(text), [wish]).length;
  assert.equal(bad('Die Matratze war nicht durchgelegen.', 'bed'), 0);
  assert.equal(bad('Es war nicht zu heiß.', 'aircon'), 0);
  assert.equal(bad('No thin walls, very quiet.', 'quiet'), 0);
  assert.equal(bad('Not misleading photos.', 'asListed'), 0);
  assert.equal(bad('The chairs were uncomfortable. The bed was great.', 'bed'), 0);
  assert.equal(bad('The bed was uncomfortable.', 'bed'), 1);
  assert.equal(bad('Sehr unbequemes Bett.', 'bed'), 1);
  assert.equal(bad('Die Matratze war durchgelegen.', 'bed'), 1);
  assert.equal(bad('Es war zu heiß.', 'aircon'), 1);
});

test('Review zu #171: „über Budget“ steht vor dem Hinweis auf wenige Bewertungen', () => {
  const { warn } = R.scoreListing({ id: '1', rating: 4, reviewCount: 6, totalPrice: 110, isTotal: true, currency: '€' }, { budget: 100 });
  assert.ok(warn.slice(0, 2).some(x => x.includes('über Budget')), warn.join('|'));
});
