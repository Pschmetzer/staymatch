// Nr. 201: Häufung von 5-Sterne-Bewertungen und kurze Allerweltstexte.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const F = require('../extension/fakecheck.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);
const NOW = Date.UTC(2026, 5, 20);
const review = (date, stars, text) => `Alex\nBewertung: ${stars} Sterne · ${date}\n${text}`;
const long = 'Die Küche war gut ausgestattet, nur die Straße ist abends etwas laut gewesen.';

test('Häufung: nur bei fast vollständig geladenen Bewertungen', () => {
  const burst = [...Array(6).fill(review('Mai 2026', 5, long)), review('Januar 2025', 4, long)];
  assert.deepEqual(F.check(burst, 7, NOW).burst, { k: 6, of: 7 });
  assert.equal(F.check(burst, 300, NOW).burst, null, 'nur eine Stichprobe neuer Bewertungen');
  assert.equal(F.check(burst, null, NOW).burst, null);
  const spread = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni'].map(m => review(m + ' 2026', 5, long));
  assert.equal(F.check(spread, 6, NOW).burst, null);
});

test('Datum und Sterne: Monatsname, „vor N Wochen“, Englisch', () => {
  assert.equal(F.monthOf('A\nMay 2026\nx', NOW), '2026-05');
  assert.equal(F.monthOf('A\nvor 2 Wochen\nx', NOW), '2026-06');
  assert.equal(F.monthOf('A\n3 months ago\nx', NOW), '2026-03');
  assert.equal(F.monthOf('A\nohne Datum', NOW), null);
  assert.ok(F.fiveStars('Rating, 5 stars'));
  assert.ok(!F.fiveStars('4,5 Sterne'));
});

test('Allerweltstexte: erst ab 6 Bewertungen und 60 %', () => {
  const generic = ['Alles super!', 'Great stay, thank you', 'Sehr schöne Wohnung', 'Top Lage, gerne wieder', 'Perfect'].map(x => review('Mai 2026', 5, x));
  assert.deepEqual(F.check([...generic, review('Mai 2026', 5, long)], 6, NOW).generic, { k: 5, of: 6 });
  assert.equal(F.check(generic, 5, NOW).generic, null);
  assert.equal(F.check([...generic.slice(0, 3), ...Array(4).fill(review('Mai 2026', 5, long))], 7, NOW).generic, null);
});

test('Unterkunftsseite zeigt den Hinweis', { skip }, async () => {
  const items = Array.from({ length: 7 }, (_, i) => `<div data-review-id="${i}"><div>Alex</div><div>Bewertung: 5 Sterne · Mai 2026</div><div>Alles super!</div></div>`).join('');
  const { w } = D.makePage({
    url: 'https://www.airbnb.de/rooms/111',
    head: '<meta property="og:title" content="Loft"><script type="application/ld+json">{"aggregateRating":{"ratingValue":"5","ratingCount":7}}</script>',
    body: `<div data-section-id="REVIEWS_DEFAULT">${items}</div>`,
    test: { roomDelay: 0, debounce: 10, roomRetry: 1e6 },
  });
  assert.ok(await D.until(() => /Allerweltstexte/.test(w.__STAYMATCH_TEST__.shadow('sm-room')?.textContent || '')));
  const text = w.__STAYMATCH_TEST__.shadow('sm-room').textContent;
  assert.match(text, /7 von 7 Bewertungen: 5 Sterne aus demselben Monat/);
});

test('Kopf und Text getrennt: Sätze im Text ändern weder Datum noch Sterne', () => {
  const F = require('../extension/fakecheck.js'), now = Date.parse('2026-06-20');
  assert.equal(F.monthOf('Alex\nvor 2 Wochen\nWir waren schon im Mai 2025 hier.', now), '2026-06');
  assert.equal(F.fiveStars('Alex\nBewertung: 4 Sterne · Mai 2026\nNot worth 5 stars.'), false);
  assert.equal(F.isGeneric('Alex\n5 stars · May 2026\nNice apartment\nNo heating\nDirty beds'), false);
  const five = 'Alex\nBewertung: 5 Sterne · Mai 2026\nDie Heizung war laut und das Bett zu kurz.';
  const old = 'Kim\nBewertung: 4 Sterne · vor 2 Jahren\nDie Küche war klein, der Balkon schön.';
  assert.equal(F.check([...Array(6).fill(five), ...Array(24).fill(old)], 30, now).burst, null);
});
