// R7-631 bis R7-640: Ruhe, Verdunkelung, Saison und Lage.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/core.js');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/extras.js');
const { StayMatchRank: R, StayMatchExtras: X, StayMatchHints: H } = globalThis;

test('R7-631 Ruhe-Indizien: Plus aus der Beschreibung, „Ohrstöpsel“ widerspricht „ruhig“', () => {
  const x = X.roomExtras({ desc: 'Das Schlafzimmer geht zum Hof. Schallisolierte Fenster.' });
  assert.deepEqual(x.quiet, ['yard', 'windows']);
  assert.ok(X.roomNotes(x).plus.some(p => /Ruhe-Indizien.*Hof.*Schallschutz/.test(p)));
  assert.deepEqual(X.roomExtras({ desc: 'The bedroom faces the courtyard.' }).quiet, ['yard']);
  assert.deepEqual(X.roomExtras({ desc: 'Keine schallisolierten Fenster. Zentrale Lage.' }).quiet, []);
  assert.equal(R.reviewConflicts(H.reviewHintData('Ohrstöpsel waren nötig.'), ['quiet']).length, 1);
  assert.deepEqual(R.reviewConflicts(H.reviewHintData('Keine Ohrstöpsel nötig.'), ['quiet']), []);
});

const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, shadow, until } = D;
test.after(D.closeAll);

// Suchseite mit Unterkünften an einem bestimmten Ort
const searchAt = (lat, lon, query) => {
  const cards = D.DEFAULT.map(c => ({ ...c, lat, lon }));
  return makePage({ body: D.searchBody(cards), chrome: chromeMock(), url: `https://www.airbnb.de/s/X/homes?${query}&adults=2` });
};
const panelBox = doc => until(() => shadow(doc, 'sm-search')?.querySelector('.box'));
const buttons = box => [...box.querySelectorAll('button')].map(b => b.textContent);

test('R7-632 Verdunkelung: im Norden im Sommer vorgeschlagen, sonst nicht', () => {
  assert.equal(X.brightNights(59.9, '2026-06-21'), true);
  assert.equal(X.brightNights(59.9, '2026-12-21'), false);
  assert.equal(X.brightNights(41.4, '2026-06-21'), false);
  assert.equal(X.brightNights(undefined, '2026-06-21'), false);
});

test('R7-632 Verdunkelung: Knopf im Suchpanel setzt den Wunsch', { skip }, async () => {
  const { doc, chrome } = searchAt(59.91, 10.75, 'checkin=2027-06-20&checkout=2027-06-24');
  const box = await panelBox(doc);
  const b = [...box.querySelectorAll('button')].find(b => /Verdunkelung wünschen/.test(b.textContent));
  assert.ok(b, 'Vorschlag fehlt');
  b.click();
  await until(() => chrome.data.quick?.wishes.includes('blackout'));
  assert.ok(chrome.data.quick.wishes.includes('blackout'));
  const south = searchAt(41.39, 2.17, 'checkin=2027-06-20&checkout=2027-06-24');
  assert.ok(!buttons(await panelBox(south.doc)).some(t => /Verdunkelung wünschen/.test(t)));
});

const notes = (amen, ctx, desc) => X.roomNotes(X.roomExtras({ amen, desc }), ctx);
const SEVILLA = { lat: 37.39, lon: -5.99 }, PRAG = { lat: 50.08, lon: 14.44 };

test('R7-633 Klima je Reisemonat: Sevilla im Juli ohne Klimaanlage, Prag im Januar ohne Heizung', () => {
  const hot = n => n.warn.some(w => /sehr heiß, Klimaanlage/.test(w)), cold = n => n.info.some(w => /kalt, Heizung/.test(w));
  assert.ok(hot(notes('WLAN', { ...SEVILLA, checkin: '2027-07-10' })));
  assert.ok(!hot(notes('Klimaanlage', { ...SEVILLA, checkin: '2027-07-10' })));
  assert.ok(!hot(notes('AC - Split-Gerät', { ...SEVILLA, checkin: '2027-07-10' })));
  assert.ok(!hot(notes('WLAN', { ...SEVILLA, checkin: '2027-01-10' })));
  assert.ok(!hot(notes('', { ...SEVILLA, checkin: '2027-07-10' })), 'ohne gelesene Ausstattung keine Aussage');
  assert.ok(cold(notes('WLAN', { ...PRAG, checkin: '2027-01-10' })));
  assert.ok(!cold(notes('Zentralheizung', { ...PRAG, checkin: '2027-01-10' })));
  assert.equal(X.climateNeed(0, 0, 7), null);
  assert.equal(X.climateNeed(undefined, undefined, 7), null);
});

test('R7-637 Dachwohnung: auch aus der Beschreibung, nur im Sommer ohne Klimaanlage', () => {
  const attic = n => n.warn.some(w => /Dachgeschoss im Hochsommer/.test(w));
  const desc = 'Gemütliche Dachwohnung im 4. Stock.';
  assert.ok(attic(notes('WLAN', { checkin: '2027-07-10', lat: 48 }, desc)));
  assert.ok(!attic(notes('Klimaanlage', { checkin: '2027-07-10', lat: 48 }, desc)));
  assert.ok(!attic(notes('WLAN', { checkin: '2027-01-10', lat: 48 }, desc)));
  assert.ok(!attic(notes('WLAN', { checkin: '2027-07-10', lat: 48 }, 'Keine Dachwohnung, Erdgeschoss.')));
});

test('R7-639 Ski-Chip: im Winter oder in den Bergen, sonst nicht', { skip }, async () => {
  const has = async (lat, lon, query) => buttons(await panelBox(searchAt(lat, lon, query).doc)).some(t => /Ski/.test(t));
  const july = 'checkin=2027-07-01&checkout=2027-07-05';
  assert.equal(await has(41.39, 2.17, july), false);
  assert.equal(await has(47.27, 11.39, july), true); // Innsbruck
  assert.equal(await has(52.52, 13.4, 'checkin=2027-01-10&checkout=2027-01-14'), true);
  assert.equal(X.inMountains(undefined, undefined), false);
});
