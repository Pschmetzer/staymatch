// R7-581 bis R7-590. Synthetische Texte (keine Airbnb-Kopien).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../extension/parse.js');
require('../extension/rank.js');
require('../extension/hints.js');
require('../extension/ferien.js');
require('../extension/extras.js');
const { StayMatchExtras: X, StayMatchFerien: F, StayMatchRank: R } = globalThis;

test('R7-581 Ferientabelle: alle Länder, gültige Zeiträume', () => {
  const dir = path.join(__dirname, '../web/data/ferien');
  for (const f of fs.readdirSync(dir)) {
    const t = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.deepEqual(Object.keys(t.periods).sort(), [...X.STATES].sort(), f);
    for (const [a, b] of Object.values(t.periods).flat()) assert.ok(/^\d{4}-\d\d-\d\d$/.test(a) && a <= b && a.startsWith(String(t.year)), `${f} ${a}`);
    assert.deepEqual(F[t.year], t.periods);
  }
});

test('R7-581 Optionen bieten alle Länder mit Namen an', () => {
  const html = fs.readFileSync(path.join(__dirname, '../extension/options.html'), 'utf8');
  assert.deepEqual([...html.matchAll(/data-i18n="extras\.land\.(\w\w)"/g)].map(m => m[1]), X.STATES);
});

test('R7-581 Hinweis nur bei Überschneidung mit den Ferien des Bundeslandes', () => {
  assert.match(X.holidayNote('BY', '2027-08-10', '2027-08-17'), /Ferienzeit in Bayern, Preise höher/);
  assert.equal(X.holidayNote('NW', '2027-09-10', '2027-09-12'), null);
  assert.equal(X.holidayNote('BY', '2027-07-30', '2027-08-02'), null); // Abreise am ersten Ferientag
  assert.ok(X.holidayNote('BY', '2028-01-02', '2028-01-05')); // Weihnachtsferien über den Jahreswechsel
  assert.equal(X.holidayNote(undefined, '2027-08-10', '2027-08-17'), null);
  assert.equal(X.holidayNote('BY', null, null), null);
});

test('R7-582 Waschmaschine zählt bei Familien und ab 5 Nächten als Wunsch', () => {
  assert.deepEqual(X.autoWishes(['quiet'], { nights: 5 }), ['quiet', 'washer']);
  assert.deepEqual(X.autoWishes([], { nights: 2, infants: 1 }), ['washer']);
  assert.deepEqual(X.autoWishes([], { nights: 4 }), []);
  assert.deepEqual(X.autoWishes(['washer'], { nights: 9 }), ['washer']);
  const l = { id: '1', kind: 'Wohnung' }, known = new Map([['1', { extra: X.roomExtras({ amen: 'WLAN' }) }]]);
  assert.deepEqual(R.wishScore(l, X.autoWishes([], { nights: 7 }), { known }).miss, ['keine Waschmaschine']);
});

test('R7-584 Spielplatz mit Café daneben zählt in „Kinder“ höher', () => {
  require('../web/core.js'); // der Plugin-Kern hat die Web-Teile nicht
  require('../web/scoring.js');
  const S = globalThis.StayMatch;
  const at = (lat, lon) => ({ lat, lon });
  const run = cafeLat => {
    const areas = [{ name: 'A', ...at(41.4, 2.17) }];
    S.scoreAreas(areas, [{ ...at(41.4005, 2.17), cat: 'kids', tags: { leisure: 'playground' } }, { ...at(cafeLat, 2.17), cat: 'chill', tags: { amenity: 'cafe' } }]);
    return areas[0];
  };
  const near = run(41.4012), far = run(41.403); // 78 m bzw. 278 m vom Spielplatz
  assert.ok(Math.abs(near.sums.kids - far.sums.kids * 1.5) < 1e-9);
  assert.equal(near.counts.kids, 1);
});

test('R7-586 Solo-Paket: sichere Gegend, Station nah, schnelle Antwort', () => {
  const { safe, nearStation, fastReply } = X.EXTRA_WISHES;
  for (const k of ['selfCheckin', 'safe', 'nearStation', 'fastReply']) assert.ok(X.PROFILES.solo.wishes.includes(k), k);
  assert.equal(safe.check(null, {}, { hints: [{ key: 'sichere Gegend', positive: true, n: 2 }] }), true);
  assert.equal(safe.check(null, {}, { hints: [{ key: 'unsicher', positive: false, n: 1 }] }), false);
  assert.equal(safe.check(null, {}, undefined), null);
  for (const d of ['Die U-Bahn ist 5 Minuten entfernt.', 'Metro direkt um die Ecke', '3 min walk to the subway station']) assert.equal(nearStation.check(X.roomExtras({ desc: d })), true, d);
  for (const d of ['45 Minuten bis zum Bahnhof', 'Ruhige Lage']) assert.equal(nearStation.check(X.roomExtras({ desc: d })), null, d);
  assert.equal(fastReply.check(null, {}, { hostInfo: { responseTime: 'hour' } }), true);
  assert.equal(fastReply.check(null, {}, {}), null);
  const known = new Map([['1', { hostInfo: { responseTime: 'day' } }]]);
  assert.deepEqual(R.wishScore({ id: '1' }, ['fastReply'], { known }).miss, ['Antwort erst innerhalb eines Tages']);
});

const BERLIN = { lat: 52.52, lon: 13.4 };

test('R7-589 Check-in im Dunkeln: Schlüsselbox und früher Sonnenuntergang', () => {
  const x = X.roomExtras({ desc: 'Schlüsselbox neben der Haustür', amen: 'WLAN' });
  const line = ctx => X.roomNotes(x, { ...BERLIN, homeZone: 'Europe/Berlin', ...ctx }).info.find(s => /Schlüsselbox und Sonnenuntergang/.test(s));
  assert.match(line({ checkin: '2027-12-21' }), /um 15:5\d/); // Berlin, kürzester Tag: etwa 15:54
  assert.equal(line({ checkin: '2027-06-21' }), undefined);
  assert.equal(line({ checkin: '2027-12-21', lat: 0, lon: 0 }), undefined); // Zone unbekannt
  assert.equal(X.roomExtras({ es: '', desc: 'Caja de seguridad' }).lockbox, false);
});

test('R7-590 Zeitzonen: 9 Uhr zu Hause, Zeitumstellung im Zeitraum', () => {
  assert.equal(X.placeZone(35.68, 139.69), 'Asia/Tokyo');
  assert.equal(X.placeZone(0, 0), null);
  const n = (there, checkin, nights) => X.timeZoneNotes('Europe/Berlin', there, checkin, nights);
  assert.deepEqual(n('Asia/Tokyo', '2027-01-10', 3), ['Dein 9-Uhr-Termin zu Hause ist dort um 17:00 Uhr']);
  assert.match(n('America/Los_Angeles', '2027-01-10', 3)[0], /um 00:00 Uhr$/);
  assert.match(n('Pacific/Auckland', '2027-01-10', 1)[0], /21:00 Uhr$/);
  assert.deepEqual(n('Europe/Paris', '2027-03-26', 4), ['Zeitumstellung am 28. März, bei dir und dort']);
  assert.ok(n('America/New_York', '2027-03-12', 4).includes('Zeitumstellung dort am 14. März'));
  assert.deepEqual(n('Europe/Paris', '2027-05-01', 7), []);
  assert.deepEqual(n('Europe/Paris', null, 7), []);
});
