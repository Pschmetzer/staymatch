// A3: Preisverlauf je Stadt als Median mit Zeitstempel
const test = require('node:test');
const assert = require('node:assert');
require('../extension/core.js');
require('../extension/i18n.js');
require('../extension/strings.js');
require('../extension/rank.js');
require('../extension/extras.js');
const X = globalThis.StayMatchExtras;

const at = (d, h = 12) => new Date(2026, 3, d, h).getTime();
const E = (o = {}) => ({ path: '/s/X', ci: '2026-05-04', nights: 2, med: 100, cur: '€', at: at(1), ...o });

test('A3: ein Eintrag je Suche und Tag, der letzte zählt; neuer Tag kommt dazu', () => {
  assert.equal(X.logPrice([E()], E({ at: at(1, 18) })), null); // gleicher Median am selben Tag: nichts schreiben
  assert.deepEqual(X.logPrice([E()], E({ med: 90, at: at(1, 18) })).map(e => e.med), [90]);
  assert.deepEqual(X.logPrice([E()], E({ med: 90, at: at(2) })).map(e => e.med), [100, 90]);
  assert.equal(X.logPrice([E({ at: undefined })], E({ at: at(2) })).length, 1); // alter Eintrag ohne Zeitstempel wird ersetzt
  assert.equal(X.logPrice(Array.from({ length: 400 }, (_, i) => E({ path: '/s/' + i })), E()).length, 400);
});

test('A3: Zeile zeigt nur diese Stadt und Währung, erst ab zwei Beobachtungen, höchstens fünf', () => {
  assert.equal(X.priceTimeline([E()], E()), null);
  assert.equal(X.priceTimeline([E(), E({ path: '/s/Y' }), E({ cur: '$' })], E()), null);
  const line = X.priceTimeline([E({ med: 120, at: at(2) }), E()], E());
  assert.match(line, /^Preisverlauf hier \(Mitte je Nacht\): 1\. Apr.*100 €.*Anreise 4\. Mai.* · 2\. Apr.*120 €/);
  const many = X.priceTimeline([1, 2, 3, 4, 5, 6, 7].map(d => E({ med: d * 10, at: at(d) })), E());
  assert.equal(many.split(' · ').length, 5);
  assert.ok(!many.includes('20 €') && many.includes('70 €'));
});

test('A3: Wochenend-Vergleich zählt jede Anreise nur einmal', () => {
  // 2026-05-04 ist ein Montag, 2026-05-08 ein Freitag. Median der Werktage: (100 + 200) / 2 = 150, auch wenn 100 dreimal beobachtet wurde.
  const log = [E({ at: at(1) }), E({ at: at(2) }), E({ at: at(3) }), E({ ci: '2026-05-05', med: 200 })];
  const notes = X.priceHistoryNotes(log, E({ ci: '2026-05-08', med: 180 }));
  assert.match(notes.join(' '), /\+20 %/);
});

test('Monatsvergleich: Monat der Suche gegen andere Monate derselben Stadt und Währung', () => {
  const juni = E({ ci: '2026-06-08', med: 120 });
  assert.deepEqual(X.monthCompare([], juni), []); // nur ein Monat: nichts zu vergleichen
  assert.deepEqual(X.monthCompare([E({ path: '/s/Y' }), E({ cur: '$' })], juni), []);
  const [line, ...rest] = X.monthCompare([E({ med: 80 }), E({ med: 100, at: at(2) })], juni);
  assert.equal(rest.length, 0);
  assert.match(line, /^Juni 2026 ist hier 20 % teurer als Mai 2026: 120 € statt 100 € je Nacht \(deine Suchen, Anreisen: 1 und 1\)$/);
  assert.match(X.monthCompare([juni], E({ med: 100 }))[0], /Mai 2026 ist hier 17 % günstiger als Juni 2026/);
  assert.match(X.monthCompare([E()], E({ ci: '2026-06-08' }))[0], /kostet hier etwa so viel wie/);
  const many = X.monthCompare(['01', '02', '03', '04', '05'].map(m => E({ ci: `2026-${m}-04` })), juni);
  assert.equal(many.length, 3);
  assert.ok(many[0].includes('März') && many[2].includes('Mai'));
});

const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

test('A3: Suchseite speichert den Suchtag und zeigt den Verlauf im Panel', { skip }, async () => {
  const old = { path: '/s/Barcelona/homes', ci: '2026-06-01', nights: 4, med: 90, cur: '€', at: at(1) };
  const chrome = D.chromeMock({ priceLog: [old] });
  // der Preisrahmen braucht mindestens 8 Unterkünfte mit Preis
  const cards = [...D.DEFAULT, ...D.DEFAULT.map(c => ({ ...c, id: '9' + c.id }))];
  const { doc } = D.makePage({ body: D.searchBody(cards), chrome, url: 'https://www.airbnb.de/s/Barcelona/homes?checkin=2026-07-01&checkout=2026-07-05&adults=4' });
  const line = await D.until(() => D.shadow(doc, 'sm-search')?.querySelector('.box')?.textContent.match(/Preisverlauf hier[^€]*90 €/));
  assert.ok(line);
  assert.equal(chrome.data.priceLog.length, 2);
  assert.ok(chrome.data.priceLog[1].at > old.at);
});
