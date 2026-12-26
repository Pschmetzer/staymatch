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
    assert.deepEqual(Object.keys(t.periods).sort(), Object.keys(X.STATES).sort(), f);
    for (const [a, b] of Object.values(t.periods).flat()) assert.ok(/^\d{4}-\d\d-\d\d$/.test(a) && a <= b && a.startsWith(String(t.year)), `${f} ${a}`);
    assert.deepEqual(F[t.year], t.periods);
  }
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
